# 551-19b: labels of a flow move only within their own column

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/FlowChart.tsx lines 48-90, src/app/trace/board/MoneyFlow.tsx lines 52-79, tests/trace-board-flow.test.ts.
Reuse: `spread` and `placeLabels` of FlowChart.tsx, `moneyItems` of MoneyFlow.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The labels of the middle and of the last column are spread together, so a small label of one column pushes down a label of the other, away from its node. And a job whose runs all cost $0 gets a money card with nothing in it.

1. FlowChart.tsx: spread() runs once for each column, that is for each `x` of the labels. Export it with a doc comment and test it with two columns that have a small label at the same height: neither moves.
2. MoneyFlow.tsx: null when `moneyItems` gives no item. A test in tests/trace-board-flows.test.ts: `moneyItems` gives no item when every run costs 0.
3. All of this is already in the working tree with its tests: check it and keep it. Change nothing that is right.

Skills: tests
Files: src/app/trace/board/FlowChart.tsx, src/app/trace/board/MoneyFlow.tsx, tests/trace-board-flow.test.ts, tests/trace-board-flows.test.ts
