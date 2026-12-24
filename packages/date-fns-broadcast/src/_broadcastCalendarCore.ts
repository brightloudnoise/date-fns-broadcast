import type { DateArg } from "date-fns";
import { addWeeks, constructFrom, set, startOfDay, toDate } from "date-fns";
import {
  civilFromDay,
  dayFromCivil,
  locate,
  period,
  periodByNumber,
  weekCount,
  weekNumber,
} from "broadcast-calendar-core";
import type { BroadcastOptions, YearStartMonth } from "./types";
import { DEFAULT_YEAR_START_MONTH } from "./types";

/**
 * The date-fns edge of the shared core.
 *
 * The calendar rule lives in `broadcast-calendar-core`, on day numbers: whole
 * days since 1970-01-01, with no time and no zone. This file is the only place
 * in the package that turns a date into a day number or a day number back into
 * a date. Every public function asks its question through the interface below,
 * so month, quarter and year answers cannot disagree, and neither can this
 * package and any other built on the same core.
 *
 * A period comes back from the core as `start` and `next`, the first day after
 * it. "End" therefore has one definition here: the first instant of `next`,
 * less a millisecond.
 *
 * Zones are handled by reading and writing wall-clock fields. A date's day
 * number is the date its own class reports (`getFullYear` and friends, which a
 * zone-carrying class answers in its zone), and a day number becomes the first
 * instant of that date in the same frame.
 */

/** Day number of the calendar date `date` reports in its own frame. */
function dayOf(date: Date): number {
  return dayFromCivil(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * First instant of a day in the machine's zone.
 *
 * `new Date(y, m, d)` reads a year from 0 to 99 as 1900 to 1999, so those
 * years go through `setFullYear`, which does not.
 */
function plainStartOf(dayNumber: number): Date {
  const { year, month, day } = civilFromDay(dayNumber);
  if (year >= 100 || year < 0) return new Date(year, month, day);
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month, day);
  return date;
}

/**
 * Memo for zone-carrying dates, where building a date from wall-clock fields
 * is the expensive step: several microseconds for a `TZDate`, against a few
 * hundredths for the arithmetic around it.
 *
 * Instants are cached, not dates, and every hit builds a fresh object, so
 * nothing mutable is shared with a caller. The key carries the class and the
 * zone it names, so two zones can never share an entry. Plain `Date`s are not
 * cached: constructing one is already cheaper than the lookup.
 */
const zonedStartCache = new Map<string, number>();
const ZONED_START_CACHE_LIMIT = 8192;

/** First instant of a day in `context`'s frame, as a timestamp. */
function zonedStartMs(dayNumber: number, context: Date): number {
  const zone = (context as { timeZone?: unknown }).timeZone;
  // Anything exotic that exposes no zone string is not cached at all. A slow
  // correct answer beats a fast wrong one.
  const key =
    typeof zone === "string"
      ? `${context.constructor.name}|${zone}|${dayNumber}`
      : null;
  if (key !== null) {
    const hit = zonedStartCache.get(key);
    if (hit !== undefined) return hit;
  }
  const { year, month, day } = civilFromDay(dayNumber);
  // `set` writes the zone's wall-clock fields and keeps the subclass.
  // `constructFrom` would keep the class but reinterpret the instant, and a
  // bare `new Date(y, m, d)` would read the wall clock in the machine's zone.
  const ms = startOfDay(set(context, { year, month, date: day })).getTime();
  if (key !== null) {
    if (zonedStartCache.size >= ZONED_START_CACHE_LIMIT) zonedStartCache.clear();
    zonedStartCache.set(key, ms);
  }
  return ms;
}

/** Whether `context` is absent or a plain `Date`, so the machine zone applies. */
function isPlain(context: Date | undefined): context is undefined {
  return context === undefined || context.constructor === Date;
}

/** First instant of a day, in `context`'s frame when it carries one. */
function startOfDayNumber<DateType extends Date>(
  dayNumber: number,
  context: DateType | undefined,
): DateType {
  if (isPlain(context)) return plainStartOf(dayNumber) as DateType;
  // From a raw instant `constructFrom` is exact: it keeps the class and zone
  // and lands on the same moment. (From wall-clock fields it would not be.)
  return constructFrom(context, zonedStartMs(dayNumber, context));
}

/** Last instant before a day begins: one millisecond before its start. */
function endBeforeDayNumber<DateType extends Date>(
  dayNumber: number,
  context: DateType | undefined,
): DateType {
  if (isPlain(context)) {
    const end = plainStartOf(dayNumber);
    end.setTime(end.getTime() - 1);
    return end as DateType;
  }
  return constructFrom(context, zonedStartMs(dayNumber, context) - 1);
}

// ---------------------------------------------------------------------------
// The interface. Everything above is how; everything below is what callers ask.
// ---------------------------------------------------------------------------

/** The three periods that are spans of month starts. */
export type BroadcastUnit = "month" | "quarter" | "year";

/**
 * Resolve `yearStartMonth`, applying {@link DEFAULT_YEAR_START_MONTH}. The one
 * place the default lives — public wrappers call this at their boundary, so the
 * core never carries an unresolved `undefined`.
 */
export function resolveYearStartMonth(
  options?: BroadcastOptions,
): YearStartMonth {
  return options?.yearStartMonth ?? DEFAULT_YEAR_START_MONTH;
}

/**
 * The anchor to use when only month *bounds* are wanted.
 *
 * Month boundaries are the same instants whatever the Year Start Month — the
 * anchor decides how months group into years, and therefore their numbers,
 * never where a month begins. So the public month bounds stay anchor-free, as
 * their signatures promise.
 */
export const MONTH_BOUNDS_ANCHOR = 0 as YearStartMonth;

/** A resolved period: where it runs, which one it is, and whose year it is in. */
export interface BroadcastPeriod<DateType extends Date = Date> {
  /** Broadcast Year Number the period belongs to. */
  readonly year: number;
  /** 1-based position within that year: month 1..12, quarter 1..4, year 1. */
  readonly number: number;
  readonly start: DateType;
  readonly end: DateType;
}

/**
 * The period of `unit` containing `date`.
 *
 * The one question every date-keyed public function asks. Month, quarter and
 * year all resolve through the same lookup, so they cannot disagree about
 * which period a date is in — which is exactly how a date could once sit
 * outside the month its own bounds named.
 */
export function periodOf<DateType extends Date>(
  date: DateArg<DateType>,
  unit: BroadcastUnit,
  ysm: YearStartMonth,
): BroadcastPeriod<DateType> {
  const context = toDate(date) as DateType;
  const { year, number, start, next } = period(dayOf(context), unit, ysm);
  return {
    year,
    number,
    start: startOfDayNumber(start, context),
    end: endBeforeDayNumber(next, context),
  };
}

/**
 * The `ordinal0`-th (0-based) period of `unit` in Broadcast Year `year`.
 *
 * The number-keyed counterpart. `context` supplies the frame to build in: a
 * year number carries no zone, so without one the result is machine-zoned,
 * which is the documented limit of the number-keyed API.
 */
export function periodByOrdinal<DateType extends Date>(
  year: number,
  unit: BroadcastUnit,
  ordinal0: number,
  ysm: YearStartMonth,
  context?: DateArg<DateType>,
): { start: DateType; end: DateType } {
  const frame =
    context === undefined ? undefined : (toDate(context) as DateType);
  const { start, next } = periodByNumber(year, unit, ordinal0 + 1, ysm);
  return {
    start: startOfDayNumber(start, frame),
    end: endBeforeDayNumber(next, frame),
  };
}

/**
 * First of the calendar month the broadcast month containing `date` is *named
 * after* — broadcast February 2024 answers 1 Feb 2024, though it starts on
 * 29 Jan. This is the value to format: the month's identity, not its bounds.
 */
export function monthAnchorOf<DateType extends Date>(
  date: DateArg<DateType>,
  ysm: YearStartMonth,
): DateType {
  const context = toDate(date) as DateType;
  const { year, slot } = locate(dayOf(context), ysm);
  return startOfDayNumber(dayFromCivil(year, ysm + slot, 1), context);
}

/** Broadcast Week Number (1..52/53) of a date, within its own Broadcast Year. */
export function weekNumberOf(
  date: DateArg<Date>,
  ysm: YearStartMonth,
): number {
  return weekNumber(dayOf(toDate(date)), ysm);
}

/** Whole weeks in a Broadcast Year: the span of its own boundaries. */
export function weekCountOf(year: number, ysm: YearStartMonth): 52 | 53 {
  return weekCount(year, ysm);
}

/**
 * Every Broadcast Week Start from `start` through `end` inclusive.
 *
 * `addWeeks`, not a fixed 7-day step: a DST transition inside the span would
 * otherwise slide later weeks off Monday.
 */
export function weeksBetweenDates<DateType extends Date>(
  start: DateType,
  end: DateType,
): DateType[] {
  const weeks: DateType[] = [];
  let current = start;
  while (current <= end) {
    weeks.push(current);
    current = addWeeks(current, 1);
  }
  return weeks;
}

/** Every Broadcast Week Start of a year, in order (length === week count). */
export function weeksOfYear(year: number, ysm: YearStartMonth): Date[] {
  const { start, end } = periodByOrdinal(year, "year", 0, ysm);
  return weeksBetweenDates(start, end);
}
