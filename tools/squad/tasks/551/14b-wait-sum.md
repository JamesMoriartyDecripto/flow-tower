# 551-14b: waitLength and sum are written once

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read the import lines and the two functions in the files below. Search src/app/trace before writing anything new.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`waitLength` is in board/timeModel.ts:53 and board/improve.ts:95; `sum` in costRows.ts:34 and board/tries.ts:14. No behaviour changes.

1. board/timeModel.ts exports `waitLength`; board/improve.ts imports it and loses its copy.
2. costRows.ts exports `sum`; board/tries.ts imports it and loses its copy.

Skills: tests
Files: src/app/trace/board/timeModel.ts, src/app/trace/board/improve.ts, src/app/trace/costRows.ts, src/app/trace/board/tries.ts
