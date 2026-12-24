# date-fns-broadcast

A date-fns extension library for broadcast calendar arithmetic — week-aligned months, three-month quarters, and a configurable year-start month.

## Overview

A broadcast calendar is a week-aligned calendar: every month contains only complete Monday–Sunday weeks, grouped into quarters of three months each. A broadcast year therefore holds 52 or 53 whole weeks rather than 365/366 days.

- **Weeks** run Monday through Sunday.
- **Months** never split a week; a broadcast month starts on the Monday on/before the 1st of its calendar month and ends on the last Sunday of that calendar month.
- **Quarters** are three broadcast months, so 12, 13 or 14 weeks. See [docs/broadcast-quarters.md](docs/broadcast-quarters.md).
- **Years** start near the first of the **Year Start Month** and contain 52 or 53 weeks.

## Design decisions

- **Default year start is January (`yearStartMonth: 0`).** Pass `{ yearStartMonth: 8 }` for a September-anchored year. January and September are the only well-tested, documented values.
- **`YearStartMonth` is typed as the full `0 | 1 | … | 11` union**, not a named subset like `0 | 8`. The boundary/53-week algorithm is correct for any anchor month, and narrowing the type now would be a breaking change to widen later. See [docs/adr/0001-year-start-month-type.md](docs/adr/0001-year-start-month-type.md).
- **A function accepts `BroadcastOptions` if and only if its output depends on where the broadcast year starts.** Year-relative helpers (`getBroadcastMonth`, `getBroadcastQuarter`, `getBroadcast{Week,Year}`, the `each*`/`startOf*`/`endOf*` year/quarter helpers, `countBroadcastWeeksInYear`, `renderBroadcastCalendar`) take it. Year-start-agnostic primitives (`startOf/endOfBroadcastWeek`, `startOf/endOfBroadcastMonth`, `countBroadcastWeeksInMonth`, `eachBroadcastWeekOfMonth`, `formatBroadcastMonth`) do not.

## Glossary

### Calendar systems

| Term | Definition | Avoid |
|------|-----------|-------|
| **Broadcast Calendar** | A week-aligned calendar where months contain only complete Mon–Sun weeks, each ending on the last Sunday of its calendar month | "broadcast calendar system" |
| **Gregorian Calendar** | The standard civil calendar with months of 28–31 days and no week-alignment constraint | "standard/regular calendar" |
| **Fiscal Calendar** | A 12-month accounting year whose start date is chosen by an organization; may or may not be week-aligned | "accounting calendar" |

### Broadcast year

| Term | Definition | Avoid |
|------|-----------|-------|
| **Broadcast Year** | A 52- or 53-week period anchored to a Year Start Month, named after the calendar year its Anchor Date falls in | "broadcast calendar year" |
| **Year Start Month** | The calendar month (0 = January … 11 = December) whose first day anchors the Broadcast Year Start; defaults to January (0) | "anchor/fiscal start month" |
| **Anchor Date** | The first day of the Year Start Month (e.g. Jan 1 or Sep 1), used to compute the Broadcast Year Start | "year anchor", "reference date" |
| **Broadcast Year Start** | The Monday of (or immediately preceding) the Anchor Date; the first day of the Broadcast Year | "start of broadcast year" |
| **Broadcast Year Number** | The calendar year the Anchor Date belongs to (the year starting Sep 2024 is broadcast year 2024), not the year it ends in | "broadcast year label" |
| **53-Week Year** | A Broadcast Year containing 53 weeks: when the Anchor Date falls on a Sunday, or on a Saturday in a year whose nearest following February is a leap month | "long year" |

### Subdivisions

| Term | Definition | Avoid |
|------|-----------|-------|
| **Broadcast Week** | A seven-day Monday–Sunday period; the atomic unit of the calendar | bare "week" |
| **Broadcast Week Number** | The ordinal position of a Broadcast Week within its Broadcast Year (1–53) | bare "week number" |
| **Broadcast Month** | A calendar month expressed as complete Broadcast Weeks only | "broadcast calendar month" |
| **Broadcast Month Number** | The ordinal position of a Broadcast Month within its Broadcast Year (1–12); month 1 = Year Start Month | bare "month number" |
| **Broadcast Quarter** | Three consecutive Broadcast Months, 12, 13 or 14 weeks long; Q1 = months 1–3, Q2 = 4–6, Q3 = 7–9, Q4 = 10–12 | bare "quarter", "13-week quarter" |
| **4-4-5 Pattern** | A retail calendar scheme that fixes every quarter at 4 + 4 + 5 weeks; the Broadcast Calendar does **not** use it, though many of its quarters happen to match | using it to describe Broadcast Quarters |

### Configuration

| Term | Definition | Avoid |
|------|-----------|-------|
| **BroadcastOptions** | The options object configuring calendar behaviour; currently carries `yearStartMonth` | bare "options/config" |
| **`yearStartMonth`** | The `BroadcastOptions` field selecting the Year Start Month (`0`–`11`, default `0` = January) | "start/anchor month" |

### Temporal package

Planned in [RFC 0002](docs/rfc/0002-temporal-package.md). The Shared Core and Day Numbers are in use by `date-fns-broadcast`; `temporal-broadcast` is not implemented yet.

| Term | Definition | Avoid |
|------|-----------|-------|
| **Broadcast Period** | Any one Broadcast Week, Month, Quarter or Year; in `temporal-broadcast`, an immutable `BroadcastWeek`, `BroadcastMonth`, `BroadcastQuarter` or `BroadcastYear` | "range", "interval" |
| **Period Number** | The ordinal position of a Broadcast Week, Month or Quarter within its Broadcast Year, counted from 1; `.number` on the object, and `weekNumber`, `monthNumber` or `quarterNumber` in number input. For a week or month it depends on the calendar and is not part of the period's identity | "index"; bare `week`, `month` or `quarter` as a key |
| **`firstMonth`** | The `broadcastCalendar()` option in `temporal-broadcast` selecting the Year Start Month, set once per calendar; `1`–`12`, default `1` = January; September is `9` | `yearStartMonth`, which is 0-based and belongs to `date-fns-broadcast` |
| **Day Number** | A calendar date as whole days since 1970-01-01, with no time or zone; the only date form the Shared Core uses | "timestamp", "epoch" |
| **Broadcast Day** | The civil date a moment belongs to once the caller has subtracted their day-start time (often 05:00 or 06:00 local) on the wall clock; a spot at 01:30 on Monday belongs to Sunday. Neither package computes it yet | "calendar day", bare "day" |
| **Shared Core** | The private package holding the calendar rule on Day Numbers (`broadcast-calendar-core`, in `packages/core`), bundled into each published package | "common", "utils" |

## Relationships

- A Broadcast Year divides into exactly 4 Broadcast Quarters.
- A Broadcast Quarter divides into exactly 3 Broadcast Months, and holds 12, 13 or 14 Broadcast Weeks.
- A Broadcast Month contains 4 or 5 Broadcast Weeks.
- A Broadcast Year contains 52 or 53 Broadcast Weeks; the extra week occurs only in a 53-Week Year.
- The Broadcast Year Number matches the calendar year of the Anchor Date, not the year the broadcast year ends.

## Terminology cautions

- **"year"** and **"month"** are overloaded: a date-fns calendar year/month vs. a Broadcast Year/Month. Always qualify — *calendar year* vs *broadcast year*, *calendar month* vs *broadcast month*.
- **Month numbers have two bases.** `yearStartMonth: 8` and `firstMonth: 9` both mean September. A bare number is ambiguous, so name the option or the month.
