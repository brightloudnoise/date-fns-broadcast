import { describe, expect, it } from "vitest";
import {
  boundary,
  civilFromDay,
  dayFromCivil,
  locate,
  monday,
  period,
  periodByNumber,
  weekCount,
  weekNumber,
} from "./index";

const DAY_MS = 86_400_000;

/** `Date` as an independent check on the integer date arithmetic. */
const utcDay = (year: number, month: number, day: number) =>
  Date.UTC(year, month, day) / DAY_MS;

/** Day number of an ISO date string, through `Date` and not the core. */
const iso = (text: string) => Date.parse(`${text}T00:00:00Z`) / DAY_MS;

/** Monday = 1 .. Sunday = 7, read from `Date`. */
const weekday = (dayNumber: number) =>
  new Date(dayNumber * DAY_MS).getUTCDay() || 7;

const FIRST = utcDay(1960, 0, 1);
const LAST = utcDay(2100, 11, 31);
const ANCHORS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/**
 * Collects failures from a sweep, so the test makes one assertion at the end.
 * An `expect` per day and anchor is millions of calls and takes minutes.
 */
function sweep(run: (fail: (message: string) => void) => void) {
  const failures: string[] = [];
  run((message) => {
    if (failures.length < 5) failures.push(message);
  });
  expect(failures).toEqual([]);
}

describe("day numbers", () => {
  it("agree with Date on every day of 1960-2100, both ways", () => {
    sweep((fail) => {
      for (let day = FIRST; day <= LAST; day++) {
        const date = new Date(day * DAY_MS);
        const civil = civilFromDay(day);
        if (
          civil.year !== date.getUTCFullYear() ||
          civil.month !== date.getUTCMonth() ||
          civil.day !== date.getUTCDate()
        ) {
          fail(`civilFromDay(${day}) = ${JSON.stringify(civil)}`);
        }
        if (dayFromCivil(civil.year, civil.month, civil.day) !== day) {
          fail(`dayFromCivil did not return ${day}`);
        }
      }
    });
  });

  it("number 1970-01-01 as day 0, and count backwards before it", () => {
    expect(dayFromCivil(1970, 0, 1)).toBe(0);
    expect(dayFromCivil(1969, 11, 31)).toBe(-1);
    expect(civilFromDay(-1)).toEqual({ year: 1969, month: 11, day: 31 });
  });

  it("carry a month outside 0..11 into the year", () => {
    expect(dayFromCivil(2024, 12, 1)).toBe(dayFromCivil(2025, 0, 1));
    expect(dayFromCivil(2024, 20, 1)).toBe(dayFromCivil(2025, 8, 1));
    expect(dayFromCivil(2024, -1, 1)).toBe(dayFromCivil(2023, 11, 1));
  });

  it("stay exact far outside the range Date is used for", () => {
    for (const year of [-5000, -1, 0, 1, 99, 1582, 9999, 250000]) {
      const day = dayFromCivil(year, 6, 15);
      expect(civilFromDay(day)).toEqual({ year, month: 6, day: 15 });
      // 365 or 366 days to the same date a year on, and no day skipped.
      expect([365, 366]).toContain(dayFromCivil(year + 1, 6, 15) - day);
      expect(civilFromDay(day + 1)).toEqual({ year, month: 6, day: 16 });
    }
    // 400 Gregorian years are exactly 146097 days.
    expect(dayFromCivil(2400, 0, 1) - dayFromCivil(2000, 0, 1)).toBe(146097);
  });
});

describe("monday", () => {
  it("is the Monday on or before every day of 1960-2100", () => {
    sweep((fail) => {
      for (let day = FIRST; day <= LAST; day++) {
        const start = monday(day);
        if (weekday(start) !== 1 || day - start < 0 || day - start > 6) {
          fail(`monday(${day}) = ${start}`);
        }
      }
    });
  });

  it("is correct on both sides of day 0", () => {
    // 1970-01-01 was a Thursday, so its week began on 1969-12-29.
    expect(monday(0)).toBe(-3);
    expect(monday(-3)).toBe(-3);
    expect(monday(-4)).toBe(-10);
    expect(monday(3)).toBe(-3);
    expect(monday(4)).toBe(4);
  });
});

/**
 * Month starts and lengths read off printed calendars, not computed. Each row
 * is the Monday a broadcast month starts on and its number of weeks, January
 * to December. The core shares its rule with both published packages, so a
 * wrong rule would pass every test that compares them; these cannot.
 *
 * Sources:
 * - 2018: Texas Association of Broadcasters, "2018 Texas Broadcast Calendar",
 *   which also numbers every week.
 * - 2025-2027: TVB, "2026 Broadcast Calendar", page 2.
 * Both are linked from docs/broadcast-quarters.md.
 */
const PRINTED: Record<number, [start: string, weeks: number][]> = {
  2018: [
    ["2018-01-01", 4],
    ["2018-01-29", 4],
    ["2018-02-26", 4],
    ["2018-03-26", 5],
    ["2018-04-30", 4],
    ["2018-05-28", 4],
    ["2018-06-25", 5],
    ["2018-07-30", 4],
    ["2018-08-27", 5],
    ["2018-10-01", 4],
    ["2018-10-29", 4],
    ["2018-11-26", 5],
  ],
  2025: [
    ["2024-12-30", 4],
    ["2025-01-27", 4],
    ["2025-02-24", 5],
    ["2025-03-31", 4],
    ["2025-04-28", 4],
    ["2025-05-26", 5],
    ["2025-06-30", 4],
    ["2025-07-28", 5],
    ["2025-09-01", 4],
    ["2025-09-29", 4],
    ["2025-10-27", 5],
    ["2025-12-01", 4],
  ],
  2026: [
    ["2025-12-29", 4],
    ["2026-01-26", 4],
    ["2026-02-23", 5],
    ["2026-03-30", 4],
    ["2026-04-27", 5],
    ["2026-06-01", 4],
    ["2026-06-29", 4],
    ["2026-07-27", 5],
    ["2026-08-31", 4],
    ["2026-09-28", 4],
    ["2026-10-26", 5],
    ["2026-11-30", 4],
  ],
  2027: [
    ["2026-12-28", 5],
    ["2027-02-01", 4],
    ["2027-03-01", 4],
    ["2027-03-29", 4],
    ["2027-04-26", 5],
    ["2027-05-31", 4],
    ["2027-06-28", 4],
    ["2027-07-26", 5],
    ["2027-08-30", 4],
    ["2027-09-27", 5],
    ["2027-11-01", 4],
    ["2027-11-29", 4],
  ],
};

/** First week number of each month on the 2018 TAB calendar. */
const PRINTED_2018_FIRST_WEEK = [1, 5, 9, 13, 18, 22, 26, 31, 35, 40, 44, 48];

describe("printed calendars", () => {
  for (const [yearText, months] of Object.entries(PRINTED)) {
    const year = Number(yearText);

    it(`${year}: every month starts and ends where the calendar prints it`, () => {
      months.forEach(([start, weeks], slot) => {
        expect(boundary(year, 0, slot)).toBe(iso(start));
        expect(boundary(year, 0, slot + 1) - boundary(year, 0, slot)).toBe(
          weeks * 7,
        );
      });
    });

    it(`${year}: every day falls in the month the calendar prints it under`, () => {
      months.forEach(([start, weeks], slot) => {
        for (let day = iso(start); day < iso(start) + weeks * 7; day++) {
          expect(locate(day, 0)).toEqual({ year, slot });
          expect(period(day, "month", 0)).toEqual({
            year,
            number: slot + 1,
            start: iso(start),
            next: iso(start) + weeks * 7,
          });
        }
      });
    });

    it(`${year}: has the 52 weeks the calendar prints`, () => {
      const printed = months.reduce((sum, [, weeks]) => sum + weeks, 0);
      expect(printed).toBe(52);
      expect(weekCount(year, 0)).toBe(printed);
    });
  }

  it("2018: week numbers match the ones printed beside each row", () => {
    PRINTED[2018].forEach(([start, weeks], slot) => {
      for (let week = 0; week < weeks; week++) {
        const day = iso(start) + week * 7;
        const printed = PRINTED_2018_FIRST_WEEK[slot] + week;
        expect(weekNumber(day, 0)).toBe(printed);
        expect(weekNumber(day + 6, 0)).toBe(printed);
      }
    });
  });

  it("2018: the first quarter is the 12 weeks the calendar shows", () => {
    // January, February and March are four weeks each; April starts week 13.
    const q1 = period(iso("2018-02-14"), "quarter", 0);
    expect(q1.start).toBe(iso("2018-01-01"));
    expect(q1.next).toBe(iso("2018-03-26"));
    expect((q1.next - q1.start) / 7).toBe(12);
  });
});

describe("the rule, for every day of 1960-2100 and every anchor", () => {
  it("names a day's month after the calendar month its week's Sunday is in", () => {
    sweep((fail) => {
      for (let day = FIRST; day <= LAST; day++) {
        const sunday = new Date((day + 7 - weekday(day)) * DAY_MS);
        const month = sunday.getUTCMonth();
        const calendarYear = sunday.getUTCFullYear();
        for (const anchor of ANCHORS) {
          const found = locate(day, anchor);
          if (
            found.year !== (month < anchor ? calendarYear - 1 : calendarYear) ||
            found.slot !== (month - anchor + 12) % 12
          ) {
            fail(`locate(${day}, ${anchor}) = ${JSON.stringify(found)}`);
          }
        }
      }
    });
  });

  it("puts a day inside the month, quarter and year it resolves to", () => {
    sweep((fail) => {
      for (let day = FIRST; day <= LAST; day++) {
        for (const anchor of ANCHORS) {
          const month = period(day, "month", anchor);
          const quarter = period(day, "quarter", anchor);
          const year = period(day, "year", anchor);
          const ok =
            [month, quarter, year].every(
              (p) =>
                p.start <= day &&
                day < p.next &&
                weekday(p.start) === 1 &&
                (p.next - p.start) % 7 === 0 &&
                p.year === month.year,
            ) &&
            quarter.number === Math.ceil(month.number / 3) &&
            year.number === 1 &&
            quarter.start <= month.start &&
            month.next <= quarter.next &&
            year.start <= quarter.start &&
            quarter.next <= year.next;
          if (!ok) fail(`day ${day}, anchor ${anchor}`);
        }
      }
    });
  });

  it("ends a month on the last Sunday of its calendar month", () => {
    for (let year = 1960; year <= 2100; year++) {
      for (let month = 0; month < 12; month++) {
        const lastDay = utcDay(year, month + 1, 0);
        const lastSunday = lastDay - (weekday(lastDay) % 7);
        expect(boundary(year, 0, month + 1) - 1).toBe(lastSunday);
      }
    }
  });
});

describe("years", () => {
  it("hold 52 or 53 weeks, and the four quarters add up to them", () => {
    for (let year = 1960; year <= 2100; year++) {
      for (const anchor of ANCHORS) {
        const weeks = weekCount(year, anchor);
        expect([52, 53]).toContain(weeks);
        let sum = 0;
        for (let quarter = 1; quarter <= 4; quarter++) {
          const { start, next } = periodByNumber(year, "quarter", quarter, anchor);
          expect([12, 13, 14]).toContain((next - start) / 7);
          sum += (next - start) / 7;
        }
        expect(sum).toBe(weeks);
      }
    }
  });

  it("are named after the calendar year they start in or beside", () => {
    // September anchor: the year starting 26 Aug 2024 is 2024, with 53 weeks.
    expect(boundary(2024, 8, 0)).toBe(iso("2024-08-26"));
    expect(weekCount(2024, 8)).toBe(53);
    expect(locate(iso("2025-01-15"), 8)).toEqual({ year: 2024, slot: 4 });
    expect(locate(iso("2025-08-31"), 8)).toEqual({ year: 2024, slot: 11 });
    expect(locate(iso("2025-09-01"), 8)).toEqual({ year: 2025, slot: 0 });
  });

  it("number weeks from 1 to the week count, in order", () => {
    for (const anchor of [0, 8]) {
      for (let year = 1965; year <= 1975; year++) {
        const start = boundary(year, anchor, 0);
        const weeks = weekCount(year, anchor);
        for (let week = 0; week < weeks; week++) {
          expect(weekNumber(start + week * 7, anchor)).toBe(week + 1);
          expect(weekNumber(start + week * 7 + 6, anchor)).toBe(week + 1);
        }
        expect(weekNumber(start + weeks * 7, anchor)).toBe(1);
        expect(weekNumber(start - 1, anchor)).toBe(weekCount(year - 1, anchor));
      }
    }
  });
});

describe("periodByNumber", () => {
  it("returns the same period a day inside it resolves to", () => {
    for (const anchor of [0, 3, 8]) {
      for (const [unit, count] of [
        ["month", 12],
        ["quarter", 4],
        ["year", 1],
      ] as const) {
        for (let number = 1; number <= count; number++) {
          const byNumber = periodByNumber(2029, unit, number, anchor);
          expect(period(byNumber.start, unit, anchor)).toEqual(byNumber);
          expect(period(byNumber.next - 1, unit, anchor)).toEqual(byNumber);
        }
      }
    }
  });
});
