---
"date-fns-broadcast": patch
---

Compute the calendar on whole-day numbers, in a core shared with the planned Temporal package. No API change.

- Faster: finding the month, quarter or year of a date takes about half the time, for a `Date` and for a `TZDate`, and its week number about a tenth.
- Fixed: dates in years 0 to 99 no longer resolve to periods in 1900 to 1999.
