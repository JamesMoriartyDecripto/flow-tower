# 551-15f: the labels of a flow keep their figure

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/FlowChart.tsx, tests/trace-board-flow.test.ts.
Reuse: fitText of Chart.tsx; placeLabels and spread of FlowChart.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen on a big job: a small node has name and value on one line, cut at the end: `reviewer $0…`, `Did not finish $…`. On a phone the middle labels are `Bu…` and `$0…`. The figure is the part that must stay.

1. FlowChart.tsx, placeLabels: when name and value do not fit on one line, the name is cut and the value stays whole (`Did not… $0.24`); when not even the value fits, only the name is written, cut. The first and the last stage get 20px more on the sides when the width is 560 or more.
2. tests/trace-board-flow.test.ts: a small node with a long name keeps its whole value, at 740px and at 330px.

Skills: tests
Files: src/app/trace/board/FlowChart.tsx, tests/trace-board-flow.test.ts
