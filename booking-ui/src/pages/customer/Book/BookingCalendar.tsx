import { useMemo, useState, type CSSProperties } from "react";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventInput } from "@fullcalendar/core";
import type { Availability, EmployeeAvailability } from "@/service/appointment";
import { clock, toDate } from "@/utils/appointment";
import {
  DEFAULT_CLOSE,
  DEFAULT_OPEN,
  columnDay,
  clockText,
  hoursText,
  isFree,
  minutesOfDay,
  startsFor,
  type Selection,
} from "./bookingTime";
import Avatar from "./Avatar";

interface Props {
  availability: Availability;
  selection: Selection | null;
  /** "Now" as of the last load, in ms. */
  asOf: number;
  /** Minutes between start times for this service. */
  step: number;
  onSelect: (employee: EmployeeAvailability, start: Date) => void;
}

/**
 * Day calendar with one column per therapist; the booking block can be dragged.
 * Not used on the booking page any more. It is kept to move into the admin calendar.
 */
const BookingCalendar = ({
  availability,
  selection,
  asOf,
  step,
  onSelect,
}: Props) => {
  const [dragging, setDragging] = useState(false);
  const now = new Date(asOf);
  const employees = availability.employees;
  const dayKey = availability.date;
  const choose = onSelect;
  const lightest = employees.length
    ? employees.reduce((a, b) => (b.busyMinutes < a.busyMinutes ? b : a)).id
    : null;
  const dayLong = toDate(`${availability.date}T00:00:00`).toLocaleDateString(
    undefined,
    { weekday: "long", day: "numeric", month: "long" },
  );

  const chooseEmployee = (employee: EmployeeAvailability) => {
    const starts = startsFor(availability, employee, now);
    if (!starts.length) return;
    const from = selection?.start.getTime() ?? 0;
    const same = starts.find((s) => s.getTime() === from);
    choose(
      employee,
      same ?? starts.find((s) => s.getTime() >= from) ?? starts[0],
    );
  };

  // Calendar geometry: the hours any therapist works that day.
  const [openMin, closeMin] = useMemo(() => {
    const ranges = employees.flatMap((e) => e.workingRanges);
    if (!ranges.length) return [DEFAULT_OPEN, DEFAULT_CLOSE];
    const open = Math.min(...ranges.map((r) => minutesOfDay(toDate(r.start))));
    const close = Math.max(
      ...ranges.map((r) => {
        const end = toDate(r.end);
        return minutesOfDay(end) === 0 ? 24 * 60 : minutesOfDay(end);
      }),
    );
    return [Math.floor(open / 60) * 60, Math.ceil(close / 60) * 60];
  }, [employees]);

  const events = useMemo<EventInput[]>(() => {
    if (!availability) return [];
    const dayStart = toDate(`${availability.date}T00:00:00`).getTime();
    const toMinutes = (value: string) =>
      Math.max(
        0,
        Math.min(24 * 60, (toDate(value).getTime() - dayStart) / 60000),
      );
    const nowMinutes = (asOf - dayStart) / 60000;
    const list: EventInput[] = [];

    availability.employees.forEach((employee, i) => {
      // Open time: shifts, minus whatever is already past.
      const open = employee.workingRanges
        .map((r) => [
          Math.max(toMinutes(r.start), nowMinutes),
          toMinutes(r.end),
        ])
        .filter(([from, to]) => to > from)
        .sort((a, b) => a[0] - b[0]);
      let cursor = openMin;
      open.forEach(([from, to]) => {
        if (from > cursor) {
          list.push({
            start: columnDay(i, cursor),
            end: columnDay(i, from),
            display: "background",
            classNames: ["spa-off"],
          });
        }
        cursor = Math.max(cursor, to);
      });
      if (cursor < closeMin) {
        list.push({
          start: columnDay(i, cursor),
          end: columnDay(i, closeMin),
          display: "background",
          classNames: ["spa-off"],
        });
      }

      employee.busy.forEach((b, n) => {
        list.push({
          id: `busy-${employee.id}-${n}`,
          title: "Booked",
          start: columnDay(i, toMinutes(b.start)),
          end: columnDay(i, toMinutes(b.end)),
          editable: false,
          classNames: ["spa-busy"],
          extendedProps: { kind: "busy" },
        });
      });
    });

    if (selection) {
      const i = availability.employees.findIndex(
        (e) => e.id === selection.employee.id,
      );
      const startMin = (selection.start.getTime() - dayStart) / 60000;
      list.push({
        id: "mine",
        title: availability.serviceName,
        start: columnDay(i, startMin),
        end: columnDay(i, startMin + availability.durationMinutes),
        durationEditable: false,
        classNames: ["spa-mine"],
        extendedProps: { kind: "mine" },
      });
    }
    return list;
  }, [availability, selection, openMin, closeMin, asOf]);

  /** The real time and therapist a calendar position stands for. */
  const resolve = (columnStart: Date) => {
    if (!availability) return null;
    const employee = availability.employees[columnStart.getDate() - 1];
    if (!employee) return null;
    const start = new Date(
      toDate(`${availability.date}T00:00:00`).getTime() +
        minutesOfDay(columnStart) * 60000,
    );
    return { employee, start };
  };

  return (
    <section
      aria-labelledby="h-cal"
      className="bg-white border border-spa-line rounded-[18px] p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="h-cal" className="m-0 text-xl font-semibold">
            2. Your therapist and calendar
          </h2>
          <p className="mt-1 mb-0 text-[15px] text-spa-muted">
            {dayLong} · all therapists
          </p>
        </div>
        <ul
          aria-label="Legend"
          className="list-none m-0 p-0 flex flex-wrap gap-x-4.5 gap-y-1.5 text-[13px] text-spa-text"
        >
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-4.5 h-3.5 rounded bg-spa-green"
            />
            Your booking
          </li>
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-4.5 h-3.5 rounded border border-[#d8d0c1]"
              style={{
                background:
                  "repeating-linear-gradient(135deg,#ece6da 0,#ece6da 4px,#e2dacb 4px,#e2dacb 8px)",
              }}
            />
            Already booked
          </li>
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-4.5 h-3.5 rounded border border-[#d8d0c1] bg-white"
            />
            Free
          </li>
        </ul>
      </div>

      <div className="booking-calendar border border-spa-line rounded-[14px] overflow-x-auto">
        <div
          style={
            {
              minWidth: 64 + availability.employees.length * 150,
              "--slot-h": `${(step * 44) / 30}px`,
            } as CSSProperties
          }
        >
          <FullCalendar
            key={`${dayKey}-${availability.employees.length}-${openMin}-${closeMin}-${step}`}
            plugins={[timeGridPlugin, interactionPlugin]}
            initialView="employees"
            views={{
              employees: {
                type: "timeGrid",
                duration: { days: availability.employees.length },
              },
            }}
            initialDate={columnDay(0)}
            headerToolbar={false}
            allDaySlot={false}
            height="auto"
            slotMinTime={`${String(Math.floor(openMin / 60)).padStart(2, "0")}:00:00`}
            slotMaxTime={
              closeMin >= 24 * 60
                ? "24:00:00"
                : `${String(Math.floor(closeMin / 60)).padStart(2, "0")}:00:00`
            }
            slotDuration={clockText(step)}
            snapDuration={clockText(step)}
            slotLabelInterval="01:00:00"
            slotLabelFormat={{
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }}
            editable
            eventDurationEditable={false}
            eventOverlap
            longPressDelay={200}
            events={events}
            dayHeaderContent={(arg) => {
              const i = arg.date.getDate() - 1;
              const employee = availability.employees[i];
              if (!employee) return null;
              const free = startsFor(availability, employee, now).length > 0;
              const on = selection?.employee.id === employee.id;
              return (
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!free}
                  onClick={() => chooseEmployee(employee)}
                  className={`w-full flex flex-col items-center gap-1 px-1.5 py-3 border-0 border-b-[3px] font-[inherit] text-center ${
                    on
                      ? "border-spa-green bg-[#f4f8f6]"
                      : "border-transparent bg-white"
                  } ${free ? "cursor-pointer text-spa-ink hover:bg-[#f4f8f6]" : "cursor-not-allowed text-spa-muted"}`}
                >
                  <Avatar employee={employee} index={i} size={36} />
                  <span className="text-sm font-semibold leading-tight">
                    {employee.fullName}
                  </span>
                  <span className="text-xs text-[#4a5650]">
                    {free ? hoursText(employee.busyMinutes) : "Fully booked"}
                  </span>
                  {employee.id === lightest && (
                    <span className="px-2 py-0.5 rounded-full bg-spa-green-50 text-spa-green-800 text-[11px] font-semibold">
                      Lightest day
                    </span>
                  )}
                </button>
              );
            }}
            eventContent={(arg) =>
              arg.event.extendedProps.kind === "mine" ? (
                <div className="px-3 py-2.5 flex flex-col gap-1 select-none">
                  <span className="text-sm font-semibold leading-tight pr-5">
                    {arg.event.title}
                  </span>
                  <span className="text-[13px] font-medium">
                    {clock(resolve(arg.event.start!)!.start)} –{" "}
                    {clock(
                      new Date(
                        resolve(arg.event.start!)!.start.getTime() +
                          availability.durationMinutes * 60000,
                      ),
                    )}
                  </span>
                  <svg
                    aria-hidden="true"
                    className="absolute top-2 right-2 opacity-85"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <circle cx="9" cy="6" r="1.8" />
                    <circle cx="15" cy="6" r="1.8" />
                    <circle cx="9" cy="12" r="1.8" />
                    <circle cx="15" cy="12" r="1.8" />
                    <circle cx="9" cy="18" r="1.8" />
                    <circle cx="15" cy="18" r="1.8" />
                  </svg>
                </div>
              ) : (
                <div className="px-2 py-1.5 text-xs font-medium">Booked</div>
              )
            }
            eventAllow={(drop) => {
              const target = resolve(drop.start);
              return (
                !!target &&
                isFree(
                  target.employee,
                  target.start,
                  availability.durationMinutes,
                  new Date(),
                )
              );
            }}
            eventDragStart={() => setDragging(true)}
            eventDragStop={() => setDragging(false)}
            eventDrop={(info) => {
              const target = resolve(info.event.start!);
              if (target) choose(target.employee, target.start);
              else info.revert();
            }}
          />
        </div>
      </div>

      <p
        aria-live="polite"
        className="m-0 text-sm leading-normal text-[#4a5650] flex items-center gap-2"
      >
        <svg
          aria-hidden="true"
          className="shrink-0"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5M12 16.5v.5" />
        </svg>
        {dragging
          ? "Release on a white area to place your booking."
          : "Drag your booking to another time or therapist, or use the start times above."}
      </p>
    </section>
  );
};

export default BookingCalendar;
