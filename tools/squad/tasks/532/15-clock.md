# 532 15: the voice says the hours the screen shows

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/voice/trace-event-report.ts, src/app/trace/time.ts lines 97-125, src/app/trace/feedMoment.ts, tests/voice-trace-report.test.ts lines 225-330. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/voice-trace-report.test.ts and tests/trace-feed.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): eventReport gives times in UTC, so the assistant says another hour than the one on screen.

1. trace-event-report.ts: delete its own `clock`; use `clock` of ../trace/time. `started` carries the day; `ended` is `clock(event.end, event.start)`.
2. A tool call and the open call give `at`, `clock(start, event.start)`, and `took`, `duration(end - start)`, in place of start and end. When the run is rebuilt both are left out: its calls have no times.
3. feedMoment.ts: the effect also shows the moment once when it subscribes, so a change of the store between the first render and the effect is not lost.
4. Tests: expected texts are built with `clock` and `duration`, so they pass in every time zone; a rebuilt run gives its calls without `at` and `took`.

Files: src/app/voice/trace-event-report.ts, src/app/trace/feedMoment.ts, tests/voice-trace-report.test.ts
