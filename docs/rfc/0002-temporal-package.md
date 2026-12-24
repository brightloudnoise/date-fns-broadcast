# RFC 0002: A Temporal package beside the date-fns one

> Status: accepted (not implemented)

## Problem

`Temporal` now ships in every major runtime, and a broadcast day is exactly what
`Temporal.PlainDate` models: a calendar date with no time or zone. We want the
go-to broadcast calendar library for Temporal, without giving up
`date-fns-broadcast` or letting two copies of the calendar rule drift apart.

No application is waiting on this, and `date-fns-broadcast` stays maintained.

## Decision

One repository, two public packages, one private core.

| Package | Published | Role |
|---|---|---|
| `date-fns-broadcast` | yes | Existing package. API unchanged, including the 0-based `yearStartMonth` |
| `temporal-broadcast` | yes, from `0.1.0` | New package, Temporal-style API |
| shared core | no | The calendar rule on integers, bundled into both builds |

The repository is renamed `broadcast-calendar`. The npm name `date-fns-broadcast`
does not change.

## Shared core

The core works on **day numbers** (whole days since 1970-01-01). No `Date`,
`Temporal` or date-fns type crosses into it; each package converts at its edges.

```ts
monday(day)                       // Monday on or before a day
boundary(year, anchor, slot)      // start of the slot-th month of a broadcast year
locate(day, anchor)               // { year, slot } holding a day
period(day, unit, anchor)         // { year, number, start, next }
weekNumber(day, anchor)
weekCount(year, anchor)
```

The lookup rests on one fact: the Sunday that ends a broadcast week always falls
in the calendar month its broadcast month is named after.

`anchor` is 0-based inside the core. Quarters are three broadcast months, so 12,
13 or 14 weeks; see [broadcast-quarters.md](../broadcast-quarters.md).

### Evidence

A throwaway prototype replaced `_broadcastCalendarCore.ts` with a 20-line integer
core and a 45-line date-fns adapter (from 236 lines, comments excluded). All 400
existing tests passed unchanged on Node 26 in UTC, America/Toronto and
Australia/Sydney.

| `periodOf(date, "month")` | Current | Prototype |
|---|---|---|
| `Date` | 1.08 µs | 0.71 µs |
| `TZDate` | 12.8 µs | 89.5 µs |

The `TZDate` regression comes from dropping the memo. The date-fns adapter must
restore a cache keyed on class and zone, as today, before release.

## `temporal-broadcast` API

Four immutable types: `BroadcastWeek`, `BroadcastMonth`, `BroadcastQuarter` and
`BroadcastYear`.

```ts
const day = Temporal.PlainDate.from("2024-10-15");
const month = BroadcastMonth.from(day, { firstMonth: 9 });

month.year;                     // 2024
month.number;                   // 2 (September is 1)
month.start;                    // PlainDate 2024-09-30
month.end;                      // PlainDate 2024-10-27, inclusive
month.weekCount;                // 4
month.weeks();                  // BroadcastWeek[], carrying firstMonth
month.contains(day);            // true
month.add(1);                   // the next broadcast month
month.toLocaleString("en-US");  // "October 2024"

BroadcastYear.from({ year: 2024 }, { firstMonth: 9 }).weekCount; // 53
```

The function-style API is not shipped alongside, so there is one way to do each
thing. The first release covers everything the 23 date-fns functions do.

### Input

- `from` takes a `Temporal.PlainDate`, or numbers: `{ year, week }`,
  `{ year, month }`, `{ year, quarter }` or `{ year }`. `month` is the position in
  the broadcast year, not the calendar month.
- Any other type throws an error that says to call `.toPlainDate()`. The check has
  to exist at runtime: `ZonedDateTime` also has `year`, `month` and `day`, so it
  could otherwise be accepted by accident.
- A `PlainDate` in another calendar is converted to ISO first. Results are always
  ISO dates.
- An impossible period throws a `RangeError` (week 53 of a 52-week year). It is
  never clamped, because that would hide a billing or reporting mistake.

### Year start

`{ firstMonth }`, 1–12, default 1, matching Temporal's month numbers. It has a
different name from `yearStartMonth` because `8` is valid in both numberings:
September when 0-based, August when 1-based. Passing `yearStartMonth`, or a value
outside 1–12, throws.

### Behaviour

- `compare` orders by start date. `equals` also requires the same `firstMonth`.
  Temporal treats calendars the same way.
- `add` and `subtract` take a whole number of periods and return a new object.
  Temporal durations have no quarter unit.
- `BroadcastMonth.toLocaleString(locales?, options?)` defaults to long month and
  year. The other three types throw, pointing to `.number`, `.year` and `.start`:
  `Intl` has no format for a quarter or week number, and the inherited method
  would return `[object Object]`. The README gives label recipes.
- JSON output holds the identifying numbers, for example
  `{"year":2024,"month":2,"firstMonth":9}`, and `from` accepts it back. If that
  `firstMonth` disagrees with one passed as an option, `from` throws.
- `renderBroadcastCalendar(year)` stays a standalone function and takes a
  `BroadcastYear`.

### Time zones

The package has no zone handling. A zone matters only when turning a moment into
a date, and the caller makes that choice. The README documents this recipe:

```ts
const zone = "Australia/Sydney";
const month = BroadcastMonth.from(instant.toZonedDateTimeISO(zone).toPlainDate());

// Query timestamps with >= from and < until, never an inclusive end.
const from = month.start.toZonedDateTime(zone);
const until = month.end.add({ days: 1 }).toZonedDateTime(zone);
```

## Runtimes and types

- Uses the global `Temporal`. No dependency and no bundled polyfill; the README
  explains how to add one.
- First native versions, from MDN's compatibility data: Chrome and Edge 144,
  Firefox 139, Safari 27.3, Node 26, Deno 2.7, Bun 1.4.
- Built with TypeScript 6.0, the first version with Temporal types.
  `typescript-eslint` currently requires a version below 6.1.

## Testing

- **Cross-check:** both packages must agree on every day of 2000–2100 for all 12
  start months: year, number, start and end for each period, plus week number and
  week count. A prototype comparison of this kind found no mismatches in 1,771,932
  checks.
- **CI:** `temporal-broadcast` runs natively on Node 26 and with a polyfill on Node
  24. `date-fns-broadcast` keeps its zone matrix
  ([ADR 0002](../adr/0002-ci-timezone-matrix.md)).

## Releases

Changesets replaces `release-it`, and the packages are versioned independently. A
core change lists both packages in its changeset, because the core is bundled into
each. Tags become `date-fns-broadcast@x.y.z` and `temporal-broadcast@x.y.z`.
Releases still run locally, and still refuse a commit whose `ci` check did not
pass. `temporal-broadcast` goes to `1.0.0` once the API has had real use.

## Order of work

1. Workspace layout, TypeScript 6.0 and Changesets. No behaviour change.
2. Shared core, with `TZDate` caching restored. Patch release of
   `date-fns-broadcast`.
3. `temporal-broadcast`, the cross-check test and CI.
4. Rename the repository, update links and READMEs, publish `0.1.0`.

`date-fns-broadcast` stays releasable after each step. The rename and every npm
publish need explicit approval at the time.

## Alternatives rejected

- **Separate repositories:** the core and cross-check test would have to be
  published or copied.
- **A separate core per package:** less work up front, but the calendar rule would
  live in two places. The existing tests make the extraction low risk.
- **Publishing the core:** a third package to version and support, with no user of
  its own.
- **Accepting `ZonedDateTime` and returning `PlainDate`:** silently drops the zone,
  and makes returning `ZonedDateTime` later a breaking change.
- **Returning the type passed in:** "end" becomes a judgement call (last
  nanosecond or last millisecond), and zone handling comes back into the library.
- **Same function names as `date-fns-broadcast`:** easier to port to, but the year
  start has to be repeated on every call, and forgetting it once silently mixes
  two calendars.
