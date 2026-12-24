# RFC 0002: A Temporal package beside the date-fns one

> Status: accepted (not implemented)

## Problem

`Temporal` now ships in every major runtime, and a broadcast day is what
`Temporal.PlainDate` models: a calendar date with no time or zone, once the
caller has applied their day-start time (see [Broadcast day](#broadcast-day)).
We want the go-to broadcast calendar library for Temporal, without giving up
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

One calendar object, and four immutable period types it creates: `BroadcastWeek`,
`BroadcastMonth`, `BroadcastQuarter` and `BroadcastYear`. They wrap ISO dates.
Temporal no longer has a calendar protocol to plug into (see
[Alternatives rejected](#alternatives-rejected)).

```ts
const calendar = broadcastCalendar({ firstMonth: 9 });
const day = Temporal.PlainDate.from("2024-10-15");
const month = calendar.month(day);

month.toPlainYearMonth();       // PlainYearMonth 2024-10, the month it is named after
month.start;                    // PlainDate 2024-09-30
month.end;                      // PlainDate 2024-10-27, inclusive
month.weekCount;                // 4
month.year;                     // 2024, the broadcast year in this calendar
month.number;                   // 2 (September is 1)
month.weeks();                  // BroadcastWeek[]
month.toBroadcastQuarter();     // Q1 of 2024
month.contains(day);            // true
month.add(1);                   // the next broadcast month
month.toString();               // "2024-10"

calendar.year({ year: 2024 }).weekCount; // 53
```

The calendar is the only way to create a period. The types have no public
constructor and no static `from`, and the function-style API is not shipped
alongside, so there is one way to do each thing.

### The calendar

`broadcastCalendar(options?)` holds the settings and has four methods: `week`,
`month`, `quarter` and `year`. Every period it returns remembers it, so
navigation and numbering never need the settings again.

The only option in the first release is `firstMonth`, 1–12, default 1, matching
Temporal's month numbers. It has a different name from `yearStartMonth` because
`8` is valid in both numberings: September when 0-based, August when 1-based.
Passing `yearStartMonth`, or a value outside 1–12, throws.

Later settings, such as a day-start time, become options here and not arguments
on every call. Two calendars with the same options are interchangeable.

### Identity

Where a week or month starts and ends does not depend on the year start. Only its
number and broadcast year do. `date-fns-broadcast` already works this way: its
week and month bounds take no options.

| Type | Identity | `toString()` |
|---|---|---|
| `BroadcastWeek` | its Monday | `2024-10-14` |
| `BroadcastMonth` | the calendar month it is named after | `2024-10` |
| `BroadcastQuarter` | broadcast year, number and `firstMonth` | `2024-Q1[firstMonth=9]` |
| `BroadcastYear` | broadcast year and `firstMonth` | `2024[firstMonth=9]` |

- `.year` and `.number` on a week or month are how its calendar counts it, not
  part of what it is. October 2024 is the same month in every calendar: month 10
  of 2024 with `firstMonth: 1`, month 2 of 2024 with `firstMonth: 9`.
- `.year` is the broadcast year, which is not always the year in the month's
  name: with `firstMonth: 9`, January 2025 has `.year` 2024.
- `equals` compares identity, so two weeks or two months are equal whatever
  calendar made them. Quarters and years must also share `firstMonth`.
- `toString()` is a stable key for grouping in a `Map` or storing, and `toJSON()`
  returns the same string. A stored week or month carries no `firstMonth`, so it
  cannot disagree with the calendar that reads it back.
- `BroadcastYear` has no `.number`.

### Input

Each calendar method takes:

- a `Temporal.PlainDate`, giving the period that contains it
- numbers: `{ year, weekNumber }`, `{ year, monthNumber }`,
  `{ year, quarterNumber }` or `{ year }`. The keys are not `week`, `month` and
  `quarter`, because `{ year: 2024, month: 10 }` reads as October but would mean
  the tenth month of the broadcast year
- the string the matching type's `toString()` produces. A quarter or year string
  whose `firstMonth` differs from the calendar's throws
- a period of the same type from another calendar. A week or month is renumbered
  for this calendar. A quarter or year throws unless `firstMonth` matches

`calendar.month` also takes a `Temporal.PlainYearMonth`, meaning the broadcast
month named after that calendar month. `toPlainYearMonth()` is the reverse.

Rules that apply to all of them:

- Any other type throws an error that says what to pass instead, such as
  `.toPlainDate()` for a `ZonedDateTime` or `monthNumber` for a `month` key. The
  check has to exist at runtime: `ZonedDateTime` and `PlainDateTime` also have
  `year`, `month` and `day`.
- Temporal objects are recognised by `Symbol.toStringTag`, not `instanceof`, so a
  polyfill's `PlainDate` works on a runtime that also has a native `Temporal`.
  Results are built from the input's own constructor, so they come from the same
  implementation as the input. Only number and string input needs a global
  `Temporal`.
- A `PlainDate` in another calendar is converted to ISO first. Results are always
  ISO dates.
- An impossible period throws a `RangeError` (week 53 of a 52-week year). It is
  never clamped, because that would hide a billing or reporting mistake.
- A period that would start or end outside `PlainDate`'s range throws a
  `RangeError`.

### Behaviour

- `compare` orders by start date. `compare` and `equals` throw when given a
  different period type.
- `add` and `subtract` take a whole number of periods and return a new object.
  Temporal durations have no quarter unit.
- `weeks()`, `months()` and `quarters()` list the periods inside a larger one.
  `toBroadcastMonth()`, `toBroadcastQuarter()` and `toBroadcastYear()` return the
  period that contains a smaller one. The upward methods are not named `month()`,
  `quarter()` and `year()` because `.year` is already the broadcast year number.
- A broadcast week number is not an ISO week number, even with `firstMonth: 1`:
  1 January 2021 is in broadcast week 1 of 2021, but `PlainDate.weekOfYear` gives
  week 53 of 2020. The README says so.
- `valueOf()` throws and points to `compare`, as Temporal's does. Otherwise
  `a < b` would compare two strings without error.
- `toLocaleString()` returns `toString()`. The inherited method would return
  `[object Object]`, and throwing would break `Array.prototype.toLocaleString`.
- Instances are frozen and hold plain fields, not `#private` ones, so they work
  inside a `Proxy` (Vue reactivity). The package recognises its own types by
  `Symbol.toStringTag`, so two installed copies of the package interoperate.

### First release

No application is waiting on this, so `0.1.0` is everything above and nothing
more. It covers what 21 of the 23 date-fns functions do. The rest waits for a
caller who needs it:

- **A localized month label** (`formatBroadcastMonth`). Until then the README
  gives a recipe. Two findings for whoever builds it:
  `PlainYearMonth.toLocaleString` throws on an ISO-calendar value, so format a
  `PlainDate`; and pass `calendar: "gregory"`, because a locale such as `fa-IR`
  otherwise prints a Persian month name. `Intl` has no format for a quarter or
  week number.
- **`renderBroadcastCalendar`**, as a standalone function taking a
  `BroadcastYear`.
- **`until` and `since`**, returning a whole number of periods.
- **Broadcast day helpers** (see [Broadcast day](#broadcast-day)).

### Time zones

The package has no zone handling. A zone matters only when turning a moment into
a date, and the caller makes that choice. The README documents this recipe:

```ts
const zone = "Australia/Sydney";
const month = calendar.month(instant.toZonedDateTimeISO(zone).toPlainDate());

// Query timestamps with >= from and < until, never an inclusive end.
const from = month.start.toZonedDateTime(zone);
const until = month.end.add({ days: 1 }).toZonedDateTime(zone);
```

### Broadcast day

A broadcast day is a `PlainDate` only after the caller has applied their
day-start time. Many broadcasters start the day at 05:00 or 06:00 local, so a
spot at 01:30 on Monday belongs to Sunday, and to the week and month before when
Monday starts one. The package does not apply this in the first release. The
README documents the step:

```ts
// Subtract on the wall clock, not on the ZonedDateTime.
const local = instant.toZonedDateTimeISO(zone).toPlainDateTime();
const broadcastDay = local.subtract({ hours: 6 }).toPlainDate();
```

Subtracting from the `ZonedDateTime` removes six exact hours, which puts spots
just after the day start on the wrong date on the two days a year the clocks
change.

Helpers for this are future work: a day-start option on the calendar, and a
method that takes a moment and a zone and returns a `PlainDate`. They will need
to handle:

- a broadcast day of 23 or 25 hours when the clocks change, so bounds are a start
  and the next start, never start plus 24 hours
- the repeated hour, which means input must be an `Instant` or `ZonedDateTime`,
  not a wall-clock time
- the skipped hour, and a day-start time that falls inside it
- the 24:00–29:59 notation some traffic systems use for times after midnight,
  which Temporal rejects

## Runtimes and types

- No dependency and no bundled polyfill; the README explains how to add one.
  Dates passed in carry their own implementation. The global `Temporal` is read
  only for number and string input, and only when a calendar method is called,
  never when the package is imported, so a polyfill can be installed after the
  import.
- First native versions, from MDN's compatibility data: Chrome and Edge 144,
  Firefox 139, Safari 27.3, Node 26, Deno 2.7, Bun 1.4.
- Built with TypeScript 6.0, the first version with Temporal types.
  `typescript-eslint` currently requires a version below 6.1.
- The published types refer to the global `Temporal` namespace. Consumers need
  TypeScript 6.0 with the `esnext` library, or their polyfill's global types.

## Testing

- **Cross-check:** both packages must agree on every day of 2000–2100 for all 12
  start months: year, number, start and end for each period, plus week number and
  week count. A prototype comparison of this kind found no mismatches in 1,771,932
  checks. The range also covers 1960–1970, so day numbers below zero are tested.
- **Published calendars:** both packages share the core, so the cross-check
  cannot catch a wrong rule. Month boundaries are also checked against printed
  calendars, starting with the TAB 2018 and TVB 2026 calendars linked from
  [broadcast-quarters.md](../broadcast-quarters.md).
- **CI:** `temporal-broadcast` runs natively on Node 26, and on Node 24 with each
  of `temporal-polyfill` and `@js-temporal/polyfill`. It also runs with polyfill
  dates on Node 26, to cover a polyfill beside a native `Temporal`.
  `date-fns-broadcast` keeps its zone matrix
  ([ADR 0002](../adr/0002-ci-timezone-matrix.md)).

## Releases

Changesets replaces `release-it`, and the packages are versioned independently. A
core change lists both packages in its changeset, because the core is bundled into
each, and CI fails a pull request that changes the core without doing so. The
core is a dev dependency of both packages and is inlined by the build, so no
published package depends on it. Tags become `date-fns-broadcast@x.y.z` and `temporal-broadcast@x.y.z`.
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

- **A custom Temporal calendar:** not possible. Temporal's calendar protocol was
  removed in 2024
  ([proposal-temporal#2826](https://github.com/tc39/proposal-temporal/issues/2826)),
  so only the built-in calendars exist.
- **Wrapping the date instead of the period:** a `BroadcastDate` with
  `broadcastMonth` and `broadcastYear` getters would have to be unwrapped at every
  Temporal call and would re-expose each `PlainDate` method. The broadcast
  calendar adds nothing to a day, and periods are what callers group and bill by.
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
- **A static `from` on each type, taking `{ firstMonth }`:** the year start is
  repeated on every call, which is the fault the next item names. Offering it
  beside the calendar object would give two ways to do each thing.
- **`firstMonth` in the identity of every period:** a stored week or month could
  then disagree with the calendar reading it, and the same October would be
  unequal to itself across calendars, though its dates are identical.
- **Same function names as `date-fns-broadcast`:** easier to port to, but the year
  start has to be repeated on every call, and forgetting it once silently mixes
  two calendars.
