# 588 p2-04: waiting for a person is not a delay

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/app/trace/board/improve.ts (`waitImprovement`, `longestWait`), src/app/trace/board/timeModel.ts (`timeShares`), src/app/trace/stats.ts (`pauses`), src/core/trace-run.ts (`runOf`, `whoOf`), src/core/trace.ts (`TraceRun`), src/core/trace-file.ts (`run`), src/core/claude-job.ts (`eventsOf`, the `input` row), tests/trace-board-improve.test.ts.
Reuse: `pauses`; `data.who` with the value `person`, which plain events already use.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): in a session with a person, the time between an answer and the next request is the person's. Analysis calls it lost and says "Start the next step sooner."

1. src/core/claude-job.ts: the `input` row of a turn with `origin` `human` in the main log has `data: { who: 'person' }`; a subagent's never has.
2. src/core/trace.ts, src/core/trace-run.ts, src/core/trace-file.ts: the optional `askedBy?: 'person'` of a run, true to an `input` event with that `who`; absent otherwise. A saved timeline keeps it, and one without it still opens.
3. src/app/trace/board/improve.ts: a pause that ends with an event with `askedBy` `person`, or with an event whose `who` is `person`, waited for a person. `waitImprovement` counts only the other pauses, in the total and in the longest, with the same limits as today; `shares.all` stays the whole span. The charts and `timeNote` do not change.
4. Append tests: only waits for a person give no advice; mixed waits count the others alone; without `askedBy` the result is as today; a timeline saved and opened keeps the field.

Files: src/core/claude-job.ts, src/core/trace.ts, src/core/trace-run.ts, src/core/trace-file.ts, src/app/trace/board/improve.ts, tests/trace-board-improve.test.ts, tests/claude-job.test.ts, tests/trace-run.test.ts, tests/trace-file.test.ts
