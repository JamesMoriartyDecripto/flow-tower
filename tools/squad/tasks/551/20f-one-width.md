# 551-20f: one width at which the charts become narrow

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; no test changes its expected value.
Read src/app/trace/board/timeLayout.ts lines 1-15, and the lines with 560 in src/app/trace/board/FlowChart.tsx, RoundsChart.tsx, TriesChart.tsx.
Reuse: `NARROW` of src/app/trace/board/timeLayout.ts. Search src/app/trace/board for other uses before you finish.
Verify: `run typecheck`, then `run test` on tests/trace-board-flow.test.ts, tests/trace-board-rounds.test.ts, tests/trace-board-tries.test.ts, tests/trace-board-time.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The width 560 is written five times in four files.

1. Move `NARROW` to src/app/trace/board/Chart.tsx as an export; timeLayout.ts, FlowChart.tsx (twice), RoundsChart.tsx and TriesChart.tsx import it. No drawing changes: `width >= 560` becomes `width >= NARROW`.

Skills: tests
Files: src/app/trace/board/Chart.tsx, src/app/trace/board/timeLayout.ts, src/app/trace/board/FlowChart.tsx, src/app/trace/board/RoundsChart.tsx, src/app/trace/board/TriesChart.tsx
