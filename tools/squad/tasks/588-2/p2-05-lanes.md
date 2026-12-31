# 588 p2-05: the rows of the time bar follow the job

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/app/trace/view.ts (`ROLE_ORDER`, `rankOf`, `tracksOf`), its callers (src/app/trace/Lanes.tsx:65, src/app/trace/store.ts:337, src/app/trace/board/timeModel.ts:40, src/app/voice/decide.ts:101, src/app/voice/trace-act-tools.ts:198, src/app/voice/trace-report.ts:213), tests/trace-view.test.ts.
Reuse: `trackOf`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): `ROLE_ORDER` in src/app/trace/view.ts:45 lists the Dev Squad's agents. The agents of any other tower come after them, in no order of their own.

1. src/app/trace/view.ts: `ROLE_ORDER` goes away. `tracksOf`: the person first, then the agents in the order of their first start (same start: by name), the script last. The doc comment says so.
2. Tests: the cases that state the old order now state the new one; new: names that no code knows, given out of order.

Files: src/app/trace/view.ts, tests/trace-view.test.ts, tests/trace-board-time.test.ts (optional), tests/voice-trace-report.test.ts (optional)
