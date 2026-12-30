# 574 10: the mark on one line, and the words of the button

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/trace/print/print.css, src/app/doc/doc.css (`.mark`, `.mark-lg`), src/app/trace/AnalysisPdf.tsx, e2e/analysis-pdf.spec.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

1. print.css: the letterhead mark has the layout it has in doc.css (`display: inline-flex`, `align-items: center`, the same gap), so the icon stands beside FLOW//TOWER and not above it. Only the mark of the letterhead, not the chart marks.
2. AnalysisPdf.tsx: the words of the button end with `file names, reports, objections and the text of your search can appear.` The search is printed on the first page when it narrows the job.
3. e2e/analysis-pdf.spec.ts, in the test that nothing is cut: the icon and the word of the letterhead are on one line (the vertical centres of their boxes differ by less than 4 px) and the icon ends before the word starts.

Files: src/app/trace/print/print.css, src/app/trace/AnalysisPdf.tsx, e2e/analysis-pdf.spec.ts
