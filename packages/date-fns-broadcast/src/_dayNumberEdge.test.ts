import { describe, expect, it } from "vitest";
import { TZDate } from "@date-fns/tz";
import {
  endOfBroadcastMonth,
  getBroadcastMonth,
  getBroadcastWeek,
  getBroadcastYear,
  startOfBroadcastMonth,
  startOfBroadcastQuarter,
  startOfBroadcastYear,
  startOfBroadcastYearByNumber,
} from "./index";

/**
 * Where a date becomes a day number and back.
 *
 * The calendar rule is tested in `broadcast-calendar-core`. These cover the
 * conversion this package adds around it, in the places it could go wrong on
 * its own: day numbers below zero, years `new Date(y, m, d)` misreads, and the
 * per-zone memo.
 */

const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

describe("dates before 1970, where day numbers are negative", () => {
  it("resolves a plain Date", () => {
    // 1 Jan 1965 was a Friday, so broadcast January 1965 starts 28 Dec 1964.
    const date = new Date(1965, 0, 15, 9, 30);
    expect(ymd(startOfBroadcastMonth(date))).toEqual([1964, 12, 28]);
    expect(ymd(endOfBroadcastMonth(date))).toEqual([1965, 1, 31]);
    expect(getBroadcastYear(date)).toBe(1965);
    expect(getBroadcastMonth(date)).toBe(1);
    expect(getBroadcastWeek(date)).toBe(3);
  });

  it("resolves a zone-carrying date in its own zone", () => {
    const date = new TZDate(1965, 0, 15, 9, 30, 0, "Australia/Sydney");
    const start = startOfBroadcastMonth(date);
    expect(start).toBeInstanceOf(TZDate);
    expect(start.timeZone).toBe("Australia/Sydney");
    expect(ymd(start)).toEqual([1964, 12, 28]);
    expect([start.getHours(), start.getMinutes()]).toEqual([0, 0]);
  });

  it("puts every day of 1969-1970 inside its own month, on Monday bounds", () => {
    for (
      let d = new Date(1969, 0, 1, 12);
      d.getFullYear() < 1971;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)
    ) {
      const start = startOfBroadcastMonth(d);
      const end = endOfBroadcastMonth(d);
      expect(start <= d && d <= end).toBe(true);
      expect(start.getDay()).toBe(1);
      expect(end.getDay()).toBe(0);
    }
  });
});

describe("years below 100, which new Date(y, m, d) reads as 19xx", () => {
  const inYear = (year: number, month: number, day: number) => {
    const date = new Date(2000, month, day, 12);
    date.setFullYear(year);
    return date;
  };

  it("keeps the year of the date it was given", () => {
    const date = inYear(50, 5, 15);
    expect(getBroadcastYear(date)).toBe(50);
    expect(startOfBroadcastMonth(date).getFullYear()).toBe(50);
    expect(startOfBroadcastYear(date).getFullYear()).toBe(49);
    expect(startOfBroadcastQuarter(date).getDay()).toBe(1);
  });

  it("builds a year from its number alone", () => {
    const start = startOfBroadcastYearByNumber(50);
    expect(start.getDay()).toBe(1);
    expect(getBroadcastYear(start)).toBe(50);
    expect([49, 50]).toContain(start.getFullYear());
  });
});

describe("the per-zone memo", () => {
  it("never lets two zones share an answer", () => {
    // The same calendar date, asked in two zones, is two different instants.
    const sydney = new TZDate(2025, 5, 15, 12, 0, 0, "Australia/Sydney");
    const toronto = new TZDate(2025, 5, 15, 12, 0, 0, "America/Toronto");
    for (let pass = 0; pass < 2; pass++) {
      const s = startOfBroadcastMonth(sydney);
      const t = startOfBroadcastMonth(toronto);
      expect(ymd(s)).toEqual([2025, 5, 26]);
      expect(ymd(t)).toEqual([2025, 5, 26]);
      expect(s.timeZone).toBe("Australia/Sydney");
      expect(t.timeZone).toBe("America/Toronto");
      expect(t.getTime() - s.getTime()).toBe(14 * 60 * 60 * 1000);
    }
  });

  it("hands back a fresh object each time, so a caller cannot corrupt it", () => {
    const date = new TZDate(2025, 5, 15, 12, 0, 0, "Australia/Sydney");
    const first = startOfBroadcastMonth(date);
    const expected = first.getTime();
    first.setFullYear(1999);
    expect(startOfBroadcastMonth(date).getTime()).toBe(expected);
  });
});
