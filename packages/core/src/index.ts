/**
 * The broadcast calendar rule, on day numbers.
 *
 * A day number is a calendar date as whole days since 1970-01-01. It has no
 * time and no zone, so nothing here can be wrong by an hour. Each published
 * package converts its own date type to and from day numbers at its edges and
 * asks every calendar question here, so the two packages cannot disagree.
 *
 * The whole calendar is one rule: a broadcast month starts on the Monday on or
 * before the 1st of the calendar month it is named after. A broadcast year is
 * twelve of those starts plus the start of the next year, and a month, quarter
 * or year is the span between two of them.
 *
 * `anchor` is the Year Start Month, 0 = January to 11 = December.
 */

/** A period that is a span of month starts. Weeks are handled separately. */
export type Unit = "month" | "quarter" | "year";

/** How many months one unit spans. */
const SPAN: Record<Unit, number> = { month: 1, quarter: 3, year: 12 };

/** A calendar date as plain numbers. `month` is 0-based, like the anchor. */
export interface Civil {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A resolved period. `next` is the first day after it, not its last day. */
export interface Period {
  /** Broadcast Year Number the period belongs to. */
  readonly year: number;
  /** 1-based position within that year. A year's own number is 1. */
  readonly number: number;
  readonly start: number;
  readonly next: number;
}

/**
 * Day number of a Gregorian date. `month` is 0-based and may run outside
 * 0..11, in which case it carries into the year.
 *
 * Integer arithmetic on the proleptic Gregorian calendar, so it is exact for
 * any year and does not depend on `Date`.
 */
export function dayFromCivil(year: number, month: number, day: number): number {
  const y = year + Math.floor(month / 12);
  const m = ((month % 12) + 12) % 12;
  // Count from 1 March, so the leap day is the last day of the counted year.
  const shifted = m < 2 ? y - 1 : y;
  const era = Math.floor(shifted / 400);
  const yearOfEra = shifted - era * 400;
  const monthFromMarch = (m + 10) % 12;
  const dayOfYear = Math.floor((153 * monthFromMarch + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** The Gregorian date of a day number. The reverse of {@link dayFromCivil}. */
export function civilFromDay(dayNumber: number): Civil {
  const z = dayNumber + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  const dayOfYear =
    dayOfEra -
    (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthFromMarch = Math.floor((5 * dayOfYear + 2) / 153);
  const month = (monthFromMarch + 2) % 12;
  return {
    year: yearOfEra + era * 400 + (month < 2 ? 1 : 0),
    month,
    day: dayOfYear - Math.floor((153 * monthFromMarch + 2) / 5) + 1,
  };
}

/** The Monday on or before a day: the start of its broadcast week. */
export function monday(dayNumber: number): number {
  // Day 0 is a Thursday. The double remainder keeps days before 1970 correct,
  // where a single `%` would return a negative number.
  return dayNumber - ((((dayNumber + 3) % 7) + 7) % 7);
}

/**
 * Start of the `slot`-th month (0-based) of Broadcast Year `year`. Slot 12 is
 * the start of the next year, which is what makes "end" a single rule: every
 * period ends where the next boundary begins.
 */
export function boundary(year: number, anchor: number, slot: number): number {
  return monday(dayFromCivil(year, anchor + slot, 1));
}

/**
 * Which month of which Broadcast Year holds a day.
 *
 * The Sunday that ends a broadcast week always falls in the calendar month its
 * broadcast month is named after, so the month is read from that Sunday.
 */
export function locate(
  dayNumber: number,
  anchor: number,
): { year: number; slot: number } {
  const { year, month } = civilFromDay(monday(dayNumber) + 6);
  return {
    year: month < anchor ? year - 1 : year,
    slot: (month - anchor + 12) % 12,
  };
}

/** The month, quarter or year containing a day. */
export function period(dayNumber: number, unit: Unit, anchor: number): Period {
  const { year, slot } = locate(dayNumber, anchor);
  const span = SPAN[unit];
  const first = slot - (slot % span);
  return {
    year,
    number: first / span + 1,
    start: boundary(year, anchor, first),
    next: boundary(year, anchor, first + span),
  };
}

/**
 * The `number`-th (1-based) month, quarter or year of Broadcast Year `year`.
 * The caller checks the range; a number past the end runs into later years.
 */
export function periodByNumber(
  year: number,
  unit: Unit,
  number: number,
  anchor: number,
): Period {
  const span = SPAN[unit];
  const first = (number - 1) * span;
  return {
    year,
    number,
    start: boundary(year, anchor, first),
    next: boundary(year, anchor, first + span),
  };
}

/** Broadcast Week Number (1..52 or 53) of a day, within its Broadcast Year. */
export function weekNumber(dayNumber: number, anchor: number): number {
  const { year } = locate(dayNumber, anchor);
  return (monday(dayNumber) - boundary(year, anchor, 0)) / 7 + 1;
}

/** Whole weeks in a Broadcast Year. */
export function weekCount(year: number, anchor: number): 52 | 53 {
  return ((boundary(year, anchor, 12) - boundary(year, anchor, 0)) / 7) as
    | 52
    | 53;
}
