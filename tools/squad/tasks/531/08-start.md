# 531 08: every selection puts the line at its start

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/useReplay.ts, in src/app/trace/store.ts the functions showPhase, openEvent and pick, in src/app/trace/replay.ts headAfter, tests/trace-replay.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): after a replay the head is under 1. Choosing a phase or a second event then leaves the line where the last replay ended, not at the start of what is selected.

1. store.ts: showPhase and pick also set head to 1, so the line stands at the start of the new selection, also while a replay is on (headAfter then enters at the first span).
2. replay.ts, headAfter: a negative elapsedMs counts as 0. The first frame's timestamp can be earlier than the moment the replay was started, and the head then steps before the start.
3. Tests in tests/trace-replay.test.ts: after a replay stopped at 0.4, showPhase and pick give a line (lineAt with clipSpans) at the start of the phase and of the first picked event; headAfter with -5 ms stays at the start.

Files: src/app/trace/store.ts, src/app/trace/replay.ts, tests/trace-replay.test.ts
