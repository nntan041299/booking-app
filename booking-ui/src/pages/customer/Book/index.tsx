import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import Layout from "@/layouts/Layout";
import DatePicker from "@/components/DatePicker";
import BookingSteps from "@/components/BookingSteps";
import Loading from "@/components/Loading";
import { getErrorMessage } from "@/rest";
import {
  getAvailability,
  holdAppointment,
  type EmployeeAvailability,
} from "@/service/appointment";
import {
  clock,
  dateKey,
  formatPrice,
  localIso,
  toDate,
} from "@/utils/appointment";
import {
  MAX_STEP_MINUTES,
  startsFor,
  stepFor,
  type Selection,
} from "./bookingTime";
import Avatar from "./Avatar";

/** How far ahead the date picker lets a customer book. */
const DAYS_AHEAD = 60;

const Book = () => {
  const { serviceId: serviceParam } = useParams();
  const serviceId = Number(serviceParam);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);
  const minDate = dateKey(today);
  const maxDate = dateKey(
    new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + DAYS_AHEAD,
    ),
  );

  // Step 1: the day. Step 2: the therapist. Step 3: the start time.
  const [date, setDate] = useState(minDate);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [startMs, setStartMs] = useState<number | null>(null);

  const current = useQuery({
    queryKey: ["availability", serviceId, date],
    queryFn: () => getAvailability(serviceId, date),
    enabled: Number.isFinite(serviceId),
    placeholderData: keepPreviousData,
  });
  const availability = current.data;
  // "Now" as of the last load, so what is shown stays stable between renders.
  const asOf = current.dataUpdatedAt || today.getTime();
  const now = new Date(asOf);

  const employees = availability?.employees ?? [];
  const startsOf = (employee: EmployeeAvailability) =>
    availability ? startsFor(availability, employee, now) : [];

  // The chosen therapist; by default the one with the lightest day who has a free time.
  const employee =
    employees.find((e) => e.id === employeeId && startsOf(e).length > 0) ??
    [...employees]
      .sort((a, b) => a.busyMinutes - b.busyMinutes)
      .find((e) => startsOf(e).length > 0) ??
    null;
  const employeeStarts = employee ? startsOf(employee) : [];
  const selection: Selection | null =
    employee && startMs !== null
      ? (() => {
          const start = employeeStarts.find((s) => s.getTime() === startMs);
          return start ? { employee, start } : null;
        })()
      : null;

  const changeDate = (value: string) => {
    if (!value) return;
    setDate(value);
    setEmployeeId(null);
    setStartMs(null);
  };
  const chooseEmployee = (picked: EmployeeAvailability) => {
    setEmployeeId(picked.id);
    setStartMs(null);
  };

  const hold = useMutation({
    mutationFn: () =>
      holdAppointment({
        employeeId: selection!.employee.id,
        serviceId,
        startAt: localIso(selection!.start),
      }),
    onSuccess: (appointment) =>
      navigate(`/appointments/${appointment.id}/confirm`),
    // Someone else may have taken the slot: show the fresh calendar.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["availability", serviceId] }),
  });

  if (!Number.isFinite(serviceId)) {
    return (
      <Layout>
        <p className="max-w-300 mx-auto px-4 md:px-8 pt-10 text-spa-muted">
          That service does not exist.
        </p>
      </Layout>
    );
  }

  const step = stepFor(availability?.durationMinutes ?? MAX_STEP_MINUTES);
  const noEmployees = !!availability && availability.employees.length === 0;
  const dayFull =
    !!availability &&
    !noEmployees &&
    employees.every((e) => startsOf(e).length === 0);
  const dayLong = toDate(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const dayShort = toDate(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  return (
    <Layout>
      <Loading isLoading={current.isLoading} />
      <div className="max-w-300 mx-auto px-4 md:px-8 pt-8 pb-16 flex flex-col gap-7">
        <div className="flex flex-col gap-5">
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 min-h-11 self-start text-[15px] font-semibold text-spa-green no-underline hover:text-spa-green-800"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
            All services
          </Link>
          <BookingSteps current={2} />
          <h1 className="sr-only">Choose a time</h1>
        </div>

        {current.isError && !availability && (
          <p role="alert" className="m-0 text-spa-danger">
            {getErrorMessage(current.error)}{" "}
            <Link to="/services" className="text-spa-green font-semibold">
              Back to services
            </Link>
          </p>
        )}

        <div className="flex flex-wrap gap-7 items-start">
          <div className="flex-[999_1_620px] min-w-0 flex flex-col gap-6">
            {availability && (
              <section
                aria-label="Selected service"
                className="bg-white border border-spa-line rounded-2xl p-4 flex flex-wrap items-center gap-x-5 gap-y-4"
              >
                {availability.imageUrl ? (
                  <img
                    src={availability.imageUrl}
                    alt=""
                    className="w-22 h-22 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-22 h-22 rounded-xl bg-spa-sand text-spa-sand-ink flex items-center justify-center shrink-0"
                  >
                    <svg
                      width="32"
                      height="32"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 21c-4.5-2-7-5.5-7-9.5C5 8 7.5 5 12 3c4.5 2 7 5 7 8.5 0 4-2.5 7.5-7 9.5z" />
                      <path d="M12 8v13" />
                    </svg>
                  </div>
                )}
                <div className="flex-[1_1_240px] min-w-0">
                  <h2 className="m-0 text-[19px] font-semibold">
                    {availability.serviceName}
                  </h2>
                  <div className="mt-1.5 text-sm font-semibold">
                    {availability.durationMinutes} min ·{" "}
                    {formatPrice(availability.price)}
                  </div>
                </div>
                <Link
                  to="/services"
                  className="inline-flex items-center min-h-11 px-4 rounded-[10px] border border-spa-border-strong text-spa-ink text-sm font-medium no-underline hover:bg-spa-canvas"
                >
                  Change service
                </Link>
              </section>
            )}

            {noEmployees && (
              <div className="border-[1.5px] border-dashed border-spa-border-strong rounded-[14px] p-7 text-center">
                <h3 className="m-0 text-lg font-semibold">
                  No therapist offers this treatment yet
                </h3>
                <p className="mt-2 mb-0 text-spa-muted">
                  Please choose another service.
                </p>
              </div>
            )}

            {availability && !noEmployees && (
              <section
                aria-labelledby="h-staff"
                className="flex flex-col gap-2.5"
              >
                <h2 id="h-staff" className="m-0 text-base font-semibold">
                  Choose a therapist
                </h2>
                <div
                  role="radiogroup"
                  aria-labelledby="h-staff"
                  className="flex flex-wrap gap-2"
                >
                  {employees.map((e, i) => {
                    const free = startsOf(e).length > 0;
                    const on = employee?.id === e.id;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={!free}
                        title={free ? undefined : "Fully booked on this day"}
                        onClick={() => chooseEmployee(e)}
                        className={`inline-flex items-center gap-2 min-h-11 pl-1.5 pr-3.5 rounded-full border-[1.5px] font-[inherit] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-spa-green ${
                          on
                            ? "border-spa-green bg-spa-green text-white"
                            : "border-spa-border-strong bg-white text-spa-ink"
                        } ${
                          free
                            ? on
                              ? "cursor-pointer"
                              : "cursor-pointer hover:border-spa-green hover:bg-spa-green-50"
                            : "cursor-not-allowed opacity-50"
                        }`}
                      >
                        <Avatar employee={e} index={i} size={32} />
                        {e.fullName}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section
              aria-label="Day and time"
              className="bg-white border border-spa-line rounded-[18px] p-6 grid gap-x-8 gap-y-6 grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] items-stretch"
            >
              <div className="flex flex-col gap-3">
                <h2 id="h-day" className="m-0 text-xl font-semibold">
                  Choose a day
                </h2>
                <DatePicker
                  value={date}
                  min={minDate}
                  max={maxDate}
                  onChange={changeDate}
                  labelledBy="h-day"
                />
              </div>

              <div className="min-w-0 flex flex-col gap-3">
                <h2 id="h-time" className="m-0 text-xl font-semibold">
                  Choose a time{" "}
                  <span className="text-[15px] font-medium text-spa-muted">
                    · every {step} minutes
                  </span>
                </h2>
                {dayFull ? (
                  <div className="flex-1 flex flex-col justify-center border-[1.5px] border-dashed border-spa-border-strong rounded-2xl p-6 text-center">
                    <h3 className="m-0 text-base font-semibold">
                      Fully booked on {dayShort}
                    </h3>
                    <p className="mt-1.5 mb-0 text-sm text-spa-muted leading-normal">
                      None of our therapists have a free{" "}
                      {availability?.durationMinutes} minute slot on this day.
                      Please choose another day.
                    </p>
                  </div>
                ) : employeeStarts.length > 0 ? (
                  <div className="relative flex-1 min-h-72 sm:min-h-0 border border-spa-line rounded-2xl">
                    <div
                      role="group"
                      aria-labelledby="h-time"
                      className="absolute inset-0 overflow-y-auto p-4 grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(84px,1fr))] content-start"
                    >
                      {employeeStarts.map((start) => {
                        const on =
                          selection?.start.getTime() === start.getTime();
                        return (
                          <button
                            key={start.getTime()}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setStartMs(start.getTime())}
                            className={`min-h-11 px-3 rounded-[10px] border-[1.5px] text-[15px] font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-spa-green ${
                              on
                                ? "bg-spa-green border-spa-green text-white"
                                : "bg-white border-spa-border-strong text-spa-ink hover:border-spa-green hover:bg-spa-green-50"
                            }`}
                          >
                            {clock(start)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="m-0 text-sm text-spa-muted">Loading times…</p>
                )}
              </div>
            </section>
          </div>

          <aside
            aria-labelledby="h-sum"
            className="flex-[1_1_320px] max-w-100 min-w-0 bg-white border border-spa-line rounded-[18px] p-6 flex flex-col gap-4.5 box-border"
          >
            <h2 id="h-sum" className="m-0 text-xl font-semibold">
              Your booking
            </h2>
            <dl className="m-0 flex flex-col gap-3.5 text-[15px]">
              <div>
                <dt className="text-[13px] font-semibold text-spa-muted">
                  Service
                </dt>
                <dd className="mt-0.5 mb-0 font-semibold">
                  {availability?.serviceName ?? "…"}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] font-semibold text-spa-muted">
                  Date
                </dt>
                <dd className="mt-0.5 mb-0 font-semibold">{dayLong}</dd>
              </div>
              {employee && availability && (
                <div>
                  <dt className="text-[13px] font-semibold text-spa-muted">
                    Therapist
                  </dt>
                  <dd className="mt-0.5 mb-0 font-semibold flex items-center gap-2.5">
                    <Avatar
                      employee={employee}
                      index={employees.indexOf(employee)}
                      size={28}
                    />
                    {employee.fullName}
                  </dd>
                </div>
              )}
              {selection && availability ? (
                <div>
                  <dt className="text-[13px] font-semibold text-spa-muted">
                    Time
                  </dt>
                  <dd className="mt-0.5 mb-0 font-semibold">
                    {clock(selection.start)} –{" "}
                    {clock(
                      new Date(
                        selection.start.getTime() +
                          availability.durationMinutes * 60000,
                      ),
                    )}{" "}
                    ({availability.durationMinutes} min)
                  </dd>
                </div>
              ) : (
                availability && (
                  <div className="px-4 py-3.5 rounded-xl bg-spa-canvas text-spa-text leading-snug">
                    {dayFull || noEmployees
                      ? "No time is free on this day. Pick another day to continue."
                      : "Choose a therapist and a time to continue."}
                  </div>
                )
              )}
            </dl>
            <div className="flex items-baseline justify-between pt-4 border-t border-spa-divider">
              <span className="text-[15px] font-medium">Total</span>
              <span
                className="text-[28px] font-semibold"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                {availability ? formatPrice(availability.price) : "…"}
              </span>
            </div>
            {hold.isError && (
              <p role="alert" className="m-0 text-sm text-spa-danger">
                {getErrorMessage(hold.error)}
              </p>
            )}
            <button
              type="button"
              disabled={!selection || hold.isPending}
              onClick={() => hold.mutate()}
              className="min-h-12.5 rounded-xl border-0 bg-spa-green text-white text-base font-semibold cursor-pointer hover:bg-spa-green-800 disabled:bg-spa-line disabled:text-spa-muted disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-spa-green"
            >
              {hold.isPending ? "Holding your time…" : "Continue"}
            </button>
          </aside>
        </div>
      </div>
    </Layout>
  );
};

export default Book;
