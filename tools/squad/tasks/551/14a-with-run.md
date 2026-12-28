# 551-14a: one filter of the events that have a run

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read the top 45 lines of the four files below. Search src/app/trace before writing anything new.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The same filter is written four times: `runsOf` in causes.ts:15 and nodeRows.ts:34, `withRun` in runTime.ts:40 and stats.ts:15, each with its own type RunEvent. No behaviour changes.

1. src/app/trace/stats.ts exports `withRun` and `RunEvent`; the other three import them and lose their copies.

Skills: tests
Files: src/app/trace/stats.ts, src/app/trace/causes.ts, src/app/trace/nodeRows.ts, src/app/trace/runTime.ts
