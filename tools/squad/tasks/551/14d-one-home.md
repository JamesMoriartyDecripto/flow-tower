# 551-14d: a test that finds a function written twice

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read the import lines of the two source files, and tests/no-suppressions.test.ts for how a test walks the source. Search src/app/trace before writing anything new.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`percent` is in normal.ts:36 and replay.ts:68, `pct` in LaneEvent.tsx:11 and TimeBar.tsx:16; nothing but a review would notice the next one.

The work is in the tree, from a run that stopped: keep it. replay.ts and TimeBar.tsx are done. Two things are left, both seen when the test ran.

1. tests/trace-one-home.test.ts, topLevelFunctions: a function ends at the first line that is only `}` or `};`, not at any line that starts with `}`: a component written as `export function X({ … }) {` over several lines has `}) {` at the start of a line, so only its props were read. That gave three false duplicates (ContextChart with ReviewFlow and SpeedChart, MoneyFlow with TimeChart, RunsChart with TriesChart) and wrong lengths. Add a case for it: two components with the same props and different bodies are not duplicates, and one of 101 lines written that way is found.
2. A true duplicate: `clip` in src/app/trace/stats.ts:127 and `clipTitle` in src/app/trace/board/timeModel.ts:58. stats.ts exports it as `clipTitle`; timeModel.ts imports it and loses its copy.

Skills: tests
Files: src/app/trace/replay.ts, src/app/trace/TimeBar.tsx, src/app/trace/stats.ts, src/app/trace/board/timeModel.ts, tests/trace-one-home.test.ts+
