# 574 06: the edge of the page, the mark and the header

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/trace/print/print.css, src/app/trace/print/printModel.ts, src/app/trace/print/AnalysisPrint.tsx, tests/analysis-print.test.ts, src/app/doc/doc.css lines 222-236, src/app/trace/board/Head.tsx, src/cli/printDoc.ts (`ANALYSIS_SOURCE`).
Verify: `run typecheck`, `run test tests/analysis-print.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: design, tests

Seen on the PDF of two real jobs:

1. The right border of every card is missing: 182 mm is 687.86 px, so the last pixel falls off the sheet. The page is 181 mm wide.
2. The word FLOW//TOWER on the first page is not in Orbitron, and since nothing on the page uses Orbitron 800, the running header of the next pages falls back to another font. Give the word of the letterhead the rule it has in doc.css (Orbitron 800, letter spacing 0.16em, `//` in the accent colour), so the weight is loaded for both.
3. The tower, the project and the job are written twice, in the header and again at the top of the head. `headerOf` gives only the line with the dates; when start and end are on the same day the day is written once: `30 December 2026, 12:42 to 12:50 UTC`. Adapt its tests, and add one for each of the two forms.

Files: src/app/trace/print/print.css, src/app/trace/print/printModel.ts, src/app/trace/print/AnalysisPrint.tsx (optional), tests/analysis-print.test.ts
