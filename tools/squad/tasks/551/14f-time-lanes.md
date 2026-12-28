# 551-14f: the lanes of the time chart in their own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/TimeChart.tsx, src/app/trace/board/timeLayout.ts and src/app/trace/board/Chart.tsx.
Reuse: Mark, Label and fitText of Chart.tsx; the measures of timeLayout.ts; `OTHER` of costRows.ts for the grey of an agent with no hue. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on tests/trace-board-time.test.ts and tests/trace-one-home.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

TimeChart (board/TimeChart.tsx:71) is one function of 170 lines. It is split in small files, and what it draws does not change.

1. New src/app/trace/board/TimeLanes.tsx with three small components: the names of the lanes, the runs, the automatic checks. TimeChart.tsx uses them, and OTHER in place of its own `'var(--dim)'` for an agent.

Skills: tests
Files: src/app/trace/board/TimeChart.tsx, src/app/trace/board/TimeLanes.tsx+
