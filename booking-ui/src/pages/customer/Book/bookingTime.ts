import type { EmployeeAvailability, Availability } from "@/service/appointment";
import { toDate } from "@/utils/appointment";

/** Longest gap between start times; shorter services start on finer steps. */
export const MAX_STEP_MINUTES = 30;
/** Services run from 5 minutes up, so 5 is the finest start step. */
export const MIN_STEP_MINUTES = 5;
/** Start times follow the service length: a 5 minute service starts every 5 minutes. */
export const stepFor = (durationMinutes: number) =>
  Math.max(
    MIN_STEP_MINUTES,
    Math.min(
      MAX_STEP_MINUTES,
      Math.floor(durationMinutes / MIN_STEP_MINUTES) * MIN_STEP_MINUTES,
    ),
  );
export const clockText = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
export const DEFAULT_OPEN = 9 * 60;
export const DEFAULT_CLOSE = 18 * 60;
/** The calendar shows one column per therapist, so each column is a stand-in day. */
export const columnDay = (index: number, minutes = 0) =>
  new Date(2001, 0, 1 + index, 0, minutes);

export const minutesOfDay = (date: Date) =>
  date.getHours() * 60 + date.getMinutes();

/** Whether the therapist can take the whole service starting at `start`. */
export const isFree = (
  employee: EmployeeAvailability,
  start: Date,
  minutes: number,
  now: Date,
) => {
  if (start.getTime() <= now.getTime()) return false;
  const end = new Date(start.getTime() + minutes * 60000);
  const inShift = employee.workingRanges.some(
    (r) => toDate(r.start) <= start && end <= toDate(r.end),
  );
  return (
    inShift &&
    !employee.busy.some((b) => toDate(b.start) < end && start < toDate(b.end))
  );
};

/** Every start time (on the service step) the therapist can take. */
export const startsFor = (
  availability: Availability,
  employee: EmployeeAvailability,
  now: Date,
) => {
  const day = toDate(`${availability.date}T00:00:00`);
  const starts: Date[] = [];
  const step = stepFor(availability.durationMinutes);
  for (let m = 0; m < 24 * 60; m += step) {
    const start = new Date(day.getTime() + m * 60000);
    if (isFree(employee, start, availability.durationMinutes, now)) {
      starts.push(start);
    }
  }
  return starts;
};

export interface Selection {
  employee: EmployeeAvailability;
  start: Date;
}

export const hoursText = (minutes: number) =>
  `${Math.round((minutes / 60) * 10) / 10} h booked`;
