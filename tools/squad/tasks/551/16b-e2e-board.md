# 551-16b: the browser tests follow the board

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines.
Read e2e/analysis.spec.ts, e2e/trace-helpers.ts, src/app/trace/Analysis.tsx lines 80-175, src/app/trace/board/Head.tsx, src/app/trace/AnalysisData.tsx lines 40-75.
Reuse: openAnalysis and expectNothingWiderThanWindow, already used in the spec. Search e2e/ before writing a helper.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser suite is run by the lead after the step.

The spec asserts the page of before: details to open, an Overview, a Cost button, a grid of objections, the trend cards, the heading `Did it work?`. The board has no details, and the table of the nodes is in All the data under `Parts of the tower`.

1. e2e/analysis.spec.ts: the cases on what is gone are replaced by what a person does now: the head says how the job ended and what to improve; each jump button brings the first card of its section into view; a click on a run of the first chart, on a band of a flow and on a point of `What went wrong` picks events in the time bar; the name of a node under `Parts of the tower` opens the Tower tab on it; openEverySection goes. The cases on width, 12px text, 200% zoom, sorting and CSV stay, on the new page.
2. New case at 1600x900 and 390x800: inside each chart no two texts overlap by more than 2px across and 4px down, and none goes out of its svg.

Skills: tests
Files: e2e/analysis.spec.ts
