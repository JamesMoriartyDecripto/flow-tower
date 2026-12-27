# 534 22: the browser cases of Analysis follow the page

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read e2e/analysis.spec.ts, e2e/trace-helpers.ts, e2e/trace-data.ts, e2e/trace.spec.ts lines 228-245, src/app/trace/Analysis.tsx, src/app/trace/AnalysisSelection.tsx, src/app/trace/AnalysisAnswers.tsx lines 25-90. All you need is here and in those files: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#534): six cases fail and the page is right: the sections are folds now and have no heading, the answer has a mark before its word, and the invented runs name no node.

1. Where a case waits for the heading "Cost" to know that Analysis is drawn (analysis.spec.ts and trace.spec.ts), it waits for the heading "Did it work?". The case of the closed sections finds a fold by its `.fold-name` and, once open, expects the heading "What drove the cost?".
2. The answer: the text ends with one of the four words.
3. The invented runs can name a node: demoJob takes an optional node id for the runs of the developer, off by default. The case of the node's name uses a real id of the Team Hub tower on screen, read from the store, and expects exactly that id to be selected.
4. At 683x384 the part that scrolls is at least 150px high without the jump row (it was 134 before this work).
5. New: a click on a point of what went well keeps "Did it work?" in view and shows the selection line; `Clear` removes it.
6. New, at 1600x900 with every fold open: each `.trend-line` lies inside its `.trend` frame (1px of tolerance), each dot's button is as wide as it is high, and the data table is at least 90% as wide as the panel.

Files: e2e/analysis.spec.ts, e2e/trace.spec.ts, e2e/trace-data.ts, e2e/trace-helpers.ts (optional)
