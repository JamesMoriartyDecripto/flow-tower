# 551-15g: the words of the time chart can be read

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/TimeChart.tsx, src/app/trace/board/TimeLanes.tsx, src/app/trace/board/TimeMoney.tsx (optional), src/app/trace/board/timeLayout.ts, tests/trace-board-time.test.ts.
Reuse: Label of Chart.tsx for text with an outline; layoutOf of timeLayout.ts for the heights. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser: `did not finish` is dark on a dark bar; `Money spent so far` touches the line and the figure of the maximum; at 390px the first time label runs out of the chart on the left and over the second.

1. A run that did not finish has its text in var(--white), and only when at least the first word fits. The title of the money line has 10px more over the top guide line, and layoutOf counts them.
2. TimeChart.tsx, the time axis: a label is anchored at the start when it would go past the left edge and at the end when past the right one, and one that would touch the label before it is left out. Tests for both points.

Skills: tests
Files: src/app/trace/board/TimeChart.tsx, src/app/trace/board/TimeLanes.tsx, src/app/trace/board/TimeMoney.tsx (optional), src/app/trace/board/timeLayout.ts, tests/trace-board-time.test.ts
