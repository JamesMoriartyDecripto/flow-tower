# 551-14c: the grey and the severities are written once

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read the top 30 lines of the files below. Search src/app/trace before writing anything new.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`OTHER = 'var(--dim)'` (an agent with no hue) is in five files; `SEVERITIES` is in board/ReviewFlow.tsx:8 and board/tiles.ts:29. No behaviour changes.

1. costRows.ts exports `OTHER`; the four charts import it and lose their copies.
2. board/tiles.ts exports `SEVERITIES`; board/ReviewFlow.tsx imports it and loses its copy.

Skills: tests
Files: src/app/trace/costRows.ts, src/app/trace/board/ContextChart.tsx, src/app/trace/board/MoneyFlow.tsx, src/app/trace/board/ReviewFlow.tsx, src/app/trace/board/SpeedChart.tsx, src/app/trace/board/tiles.ts
