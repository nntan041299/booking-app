import { useState } from "react";
import { dateKey, toDate } from "@/utils/appointment";

interface DatePickerProps {
  /** Selected day as "yyyy-mm-dd". */
  value: string;
  /** Earliest and latest day that can be picked, as "yyyy-mm-dd". */
  min: string;
  max: string;
  onChange: (value: string) => void;
  /** Id of the element that describes the picker. */
  labelledBy?: string;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const parse = (value: string) => toDate(`${value}T00:00:00`);
const monthStart = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), 1);

const Chevron = ({ dir }: { dir: "left" | "right" }) => (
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
    <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
  </svg>
);

/** A month calendar, always visible: pick one day between `min` and `max`. */
const DatePicker = ({
  value,
  min,
  max,
  onChange,
  labelledBy,
}: DatePickerProps) => {
  const [month, setMonth] = useState(() => monthStart(parse(value)));

  const minDate = parse(min);
  const maxDate = parse(max);
  const todayKey = dateKey(new Date());

  // Monday-first grid of whole weeks that covers the month.
  const first = month;
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0,
  ).getDate();
  const cells = Array.from(
    { length: Math.ceil((lead + daysInMonth) / 7) * 7 },
    (_, i) =>
      i < lead || i >= lead + daysInMonth
        ? null
        : new Date(first.getFullYear(), first.getMonth(), i - lead + 1),
  );

  const canPrev = monthStart(minDate) < first;
  const canNext = first < monthStart(maxDate);
  const shift = (by: number) =>
    setMonth(new Date(first.getFullYear(), first.getMonth() + by, 1));

  const navButton =
    "w-10 h-10 inline-flex items-center justify-center rounded-full border-0 bg-transparent text-spa-ink cursor-pointer hover:bg-spa-hover disabled:text-spa-inactive-dot disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-spa-green";

  return (
    <div
      role="group"
      aria-label="Choose a day"
      aria-describedby={labelledBy}
      className="w-full max-w-80 bg-white border border-spa-line rounded-2xl p-4"
    >
      <div>
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            aria-label="Previous month"
            disabled={!canPrev}
            onClick={() => shift(-1)}
            className={navButton}
          >
            <Chevron dir="left" />
          </button>
          <div
            aria-live="polite"
            className="text-[15px] font-semibold text-spa-ink"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {first.toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })}
          </div>
          <button
            type="button"
            aria-label="Next month"
            disabled={!canNext}
            onClick={() => shift(1)}
            className={navButton}
          >
            <Chevron dir="right" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="h-8 flex items-center justify-center text-xs font-semibold text-spa-muted"
            >
              {w}
            </div>
          ))}
          {cells.map((cell, i) => {
            if (!cell) return <div key={i} />;
            const key = dateKey(cell);
            const off = cell < minDate || cell > maxDate;
            const on = key === value;
            const isToday = key === todayKey;
            return (
              <button
                key={i}
                type="button"
                disabled={off}
                aria-pressed={on}
                aria-label={cell.toLocaleDateString(undefined, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                aria-current={isToday ? "date" : undefined}
                onClick={() => {
                  onChange(key);
                }}
                className={`mx-auto w-10 h-10 rounded-full border-0 text-[15px] font-[inherit] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-spa-green ${
                  on
                    ? "bg-spa-green text-white font-semibold"
                    : off
                      ? "bg-transparent text-spa-inactive-dot opacity-45 cursor-not-allowed"
                      : `bg-transparent text-spa-ink cursor-pointer hover:bg-spa-green-50 ${isToday ? "font-semibold ring-1 ring-inset ring-spa-green" : ""}`
                }`}
              >
                {cell.getDate()}
              </button>
            );
          })}
        </div>

        <div className="flex justify-start items-center mt-3 pt-3 border-t border-spa-divider">
          <button
            type="button"
            disabled={todayKey < min || todayKey > max}
            onClick={() => {
              onChange(todayKey);
              setMonth(monthStart(new Date()));
            }}
            className="min-h-10 px-3 rounded-[10px] border-0 bg-transparent text-sm font-semibold text-spa-green cursor-pointer hover:bg-spa-green-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Today
          </button>
        </div>
      </div>
    </div>
  );
};

export default DatePicker;
