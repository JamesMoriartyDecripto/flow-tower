# 551-17c: figures of the flow on a phone, and the key of the cut answers

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/FlowChart.tsx, src/app/trace/board/RunsChart.tsx, tests/trace-board-flow.test.ts, tests/trace-board-runs.test.ts.
Reuse: oneLine and placeLabels of FlowChart.tsx; the class `faded` of a bar part (board.css) for how a cut answer is drawn. Search src/app before writing a rule or a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after, the lead runs the browser tests.

Seen at 390px: a middle node of the flow says `Bu…` and `$0…`; the key of `Which runs cost the most?` shows a plain grey square for the cut answers, while in the bars they are the faded colour of the agent with a red edge.

1. FlowChart.tsx: in a node with two lines the value is written whole, or not at all when it does not fit, never cut; the room of a middle label is the gap to the next node less 8px, not 24.
2. RunsChart.tsx: the key says `faded: spent on cut answers`. A test for each.

Skills: tests
Files: src/app/trace/board/FlowChart.tsx, src/app/trace/board/RunsChart.tsx, tests/trace-board-flow.test.ts, tests/trace-board-runs.test.ts
