# 574 04: the printed page, after a look at a real job on paper

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/trace/print/AnalysisPrint.tsx, src/app/trace/print/print.css, src/app/trace/board/board.css from line 118, src/app/trace/board/MoreCharts.tsx, src/app/trace/AnalysisBoard.tsx, src/app/doc/Mark.tsx, src/app/mountApp.tsx lines 1-12, and `grep -n "legend-key\|mark-icon\|mark-word" -r src/app`.
Verify: `run typecheck`, `run test tests/analysis-print.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: design

Seen on the PDF of a job with 167 runs. The charts are right; these are not:

1. The fonts are missing: AnalysisPrint.tsx imports the same `@fontsource` files as mountApp.tsx.
2. The Flow Tower mark fills the first page. In print.css give it a fixed size: icon 7 mm high, the word beside it in the display font at 14 pt, on one line. Its class `mark` is also the class of the chart marks: write a selector that touches only the one in the letterhead.
3. The tiles: `.analysis-print .lib-stats` has four columns and wins over `.trace-charts .tile`, so each tile has its text in a quarter of its width. A tile has one column. The five tiles are in one row of three and one of two, or in one row of five if every text fits; a drawing is never wider than its tile and a tile's label wraps instead of being cut. Together with the head they fit the first page.
4. The legends have no colour swatch: their rule is in styles.css, which this page does not load. Give `.legend-key i` the size it has there.
5. Words for a screen: on paper the note of "What went well, and what went wrong?" does not say to click, and the lines have no "show". Use the `print` prop of AnalysisBoard, passed to MoreCharts; the screen stays as it is.
6. `data-doc-error` holds the sentence shown on the page, not `1`, so the server can name the problem.
7. The date lines of the header stand close together, as one block (no paragraph margins over 1 mm), with the scope sentence, when there is one, in the ink colour and not dimmed.

Files: src/app/trace/print/AnalysisPrint.tsx, src/app/trace/print/print.css, src/app/trace/AnalysisBoard.tsx, src/app/trace/board/MoreCharts.tsx
