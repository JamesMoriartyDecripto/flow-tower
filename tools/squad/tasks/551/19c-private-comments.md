# 551-19c: no comment on private functions

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read the lines named below.
Reuse: nothing to reuse: only comments go. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The style rules keep a doc comment only on an exported function.

1. Delete the `/** … */` line right above these private functions, and nothing else: `moneyOrders` (MoneyFlow.tsx), `reviewOrders` (ReviewFlow.tsx), `Drawing` (Tiles.tsx), `runTip` (TimeLanes.tsx), `gapsOf` (timeModel.ts).

Skills: tests
Files: src/app/trace/board/MoneyFlow.tsx, src/app/trace/board/ReviewFlow.tsx, src/app/trace/board/Tiles.tsx, src/app/trace/board/TimeLanes.tsx, src/app/trace/board/timeModel.ts
