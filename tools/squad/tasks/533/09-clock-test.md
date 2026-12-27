# 533 09: the clock test in every time zone

Rules: English only; edit only the file named below; TypeScript strict; no new comment.
Read tests/trace-time.test.ts lines 1-20. All you need is here: do not search further.
Verify: `run typecheck`, `run test` on tests/trace-time.test.ts; `finish` with a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): one of the times is midnight UTC, so a minute before is another day on a machine in UTC and the test fails there.

1. The times are built with `new Date(year, month, day, hour, minute).getTime()`, the machine's own time: 5 March 2024 09:07, 31 December 2024 23:59, 14 July 2025 00:05.
2. Add a case: a previous tick one minute before local midnight gives the day and the time.

Files: tests/trace-time.test.ts
