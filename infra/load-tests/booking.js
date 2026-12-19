// k6 load test for the booking flow. See "Load testing" in the repository README.
//
//   k6 run -e BASE_URL=http://localhost:8080/booking-service/api -e PASSWORD='<password>' booking.js
//
// Each iteration: register a new customer, sign in, find a service, search its availability from
// today onwards, book the nearest free time and pay for it.
//
// It writes real data (users and appointments). Only run it against a local or test environment.
import http from "k6/http";
import { check, fail, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const required = (name) => {
  if (!__ENV[name]) throw new Error(`Set ${name}, for example: k6 run -e ${name}=... booking.js`);
  return __ENV[name];
};

const BASE_URL = required("BASE_URL").replace(/\/+$/, "");
const PASSWORD = required("PASSWORD"); // given to every test customer, at least 8 characters
const PAY = __ENV.PAY !== "false"; // PAY=false leaves the booking unpaid, so it expires by itself
const SERVICE_ID = __ENV.SERVICE_ID ? Number(__ENV.SERVICE_ID) : null; // default: a random active service
const SEARCH_DAYS = Number(__ENV.SEARCH_DAYS || 14);
const MAX_ATTEMPTS = Number(__ENV.MAX_ATTEMPTS || 20); // tries per iteration when slots are taken
const LEAD_MINUTES = 2; // do not book a time that starts almost immediately

const bookingSuccess = new Rate("booking_success");
const slotConflicts = new Counter("slot_conflicts");
const bookingFlow = new Trend("booking_flow_duration", true);

// ---- Load settings: edit these two lines to change the load ----
const VUS = 1; // users at the same time
const DURATION = ""; // for example "30s" or "5m"; empty = one iteration per user, then stop
// -----------------------------------------------------------------
export const options = {
  vus: VUS,
  ...(DURATION ? { duration: DURATION } : { iterations: VUS }),
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
    checks: ["rate>0.99"],
    booking_success: ["rate>0.95"],
  },
};

/** Request settings. `name` groups URLs that differ only by id or query in the results. */
const params = (name, token, extra = {}) => ({
  headers: {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  tags: { name },
  ...extra,
});

/** The `data` field of a successful response; stops the iteration otherwise. */
const expect = (response, status, step) => {
  if (!check(response, { [`${step}: status ${status}`]: (r) => r.status === status })) {
    fail(`${step} failed with ${response.status}: ${response.body}`);
  }
  return response.json("data");
};

const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// The API uses local date-times without a zone, e.g. "2026-11-23T10:30:00".
const minuteOfDay = (value) => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));

/** Same start times as the web app: every service length, between 5 and 30 minutes apart. */
const stepFor = (duration) => Math.max(5, Math.min(30, Math.floor(duration / 5) * 5));

/** Every free (time, employee) on the day, nearest first. Ties are shuffled to spread the users out. */
const freeSlots = (availability, earliestMinute) => {
  const duration = availability.durationMinutes;
  const step = stepFor(duration);
  const slots = [];
  for (const employee of availability.employees) {
    for (let start = 0; start + duration <= 24 * 60; start += step) {
      const end = start + duration;
      const working = employee.workingRanges.some(
        (r) => minuteOfDay(r.start) <= start && end <= minuteOfDay(r.end),
      );
      const busy = employee.busy.some(
        (b) => minuteOfDay(b.start) < end && start < minuteOfDay(b.end),
      );
      if (start >= earliestMinute && working && !busy) {
        slots.push({
          employeeId: employee.id,
          startAt: `${availability.date}T${pad(Math.floor(start / 60))}:${pad(start % 60)}:00`,
          tie: Math.random(),
        });
      }
    }
  }
  return slots.sort((a, b) => a.startAt.localeCompare(b.startAt) || a.tie - b.tie);
};

const register = () => {
  const id = `k6_${__VU}_${__ITER}_${Date.now()}`;
  const email = `${id}@example.com`;
  const body = { username: id, email, fullName: `K6 Customer ${__VU}-${__ITER}`, password: PASSWORD };
  expect(http.post(`${BASE_URL}/auth/register`, JSON.stringify(body), params("register")), 201, "register");
  const login = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username: email, password: PASSWORD }),
    params("login"),
  );
  return expect(login, 200, "login").accessToken;
};

const pickService = (token) => {
  const page = expect(
    http.get(`${BASE_URL}/services?active=true&size=100`, params("search services", token)),
    200,
    "search services",
  );
  const services = SERVICE_ID ? page.content.filter((s) => s.id === SERVICE_ID) : page.content;
  if (!services.length) fail("No active service to book");
  return services[Math.floor(Math.random() * services.length)];
};

/** Books the nearest free time, looking one day further whenever a day has nothing left. */
const bookNearest = (token, serviceId) => {
  const taken = new Set();
  let attempts = 0;
  for (let offset = 0; offset < SEARCH_DAYS && attempts < MAX_ATTEMPTS; ) {
    const now = new Date();
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const availability = expect(
      http.get(
        `${BASE_URL}/appointments/availability?serviceId=${serviceId}&date=${dateKey(day)}`,
        params("search availability", token),
      ),
      200,
      "search availability",
    );
    const earliest = offset === 0 ? now.getHours() * 60 + now.getMinutes() + LEAD_MINUTES : 0;
    const slot = freeSlots(availability, earliest).find((s) => !taken.has(`${s.employeeId} ${s.startAt}`));
    if (!slot) {
      offset++;
      continue;
    }

    attempts++;
    const response = http.post(
      `${BASE_URL}/appointments`,
      JSON.stringify({ serviceId, employeeId: slot.employeeId, startAt: slot.startAt }),
      // 409 means another user took the time first: expected under load, not an error.
      params("book", token, { responseCallback: http.expectedStatuses(201, 409) }),
    );
    if (response.status === 409) {
      slotConflicts.add(1);
      taken.add(`${slot.employeeId} ${slot.startAt}`);
      continue; // search the same day again for the next nearest time
    }
    return expect(response, 201, "book");
  }
  return null;
};

export default function () {
  const started = Date.now();
  let succeeded = false;
  try {
    const token = register();
    const service = pickService(token);
    let appointment = bookNearest(token, service.id);
    if (!check(appointment, { "found and booked a free time": (a) => a !== null })) return;

    if (PAY) {
      appointment = expect(
        http.post(`${BASE_URL}/appointments/${appointment.id}/pay`, "{}", params("pay", token)),
        200,
        "pay",
      );
    }
    const mine = expect(
      http.get(`${BASE_URL}/appointments`, params("my appointments", token)),
      200,
      "my appointments",
    );
    const wanted = PAY ? "UPCOMING" : "WAITING_PAYMENT";
    succeeded = check(mine, {
      [`booking is listed as ${wanted}`]: (list) =>
        list.some((a) => a.id === appointment.id && a.status === wanted),
    });
    if (succeeded) bookingFlow.add(Date.now() - started);
  } finally {
    bookingSuccess.add(succeeded);
    sleep(1);
  }
}
