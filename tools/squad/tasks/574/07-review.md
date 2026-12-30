# 574 07: one copy of the paper frame

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/doc/doc.css lines 1-85, src/app/doc/page.css, src/app/main.tsx, src/core/analysis-check.ts lines 1-12, src/app/trace/print/AnalysisPrint.tsx lines 36-60, e2e/analysis-pdf.spec.ts lines 1-40.
Verify: `run typecheck`, `run test tests/analysis-check.test.ts`; `finish` with the output and a `Known gaps:` line.

1. The rules of the sheet are in both files. page.css is their only place: remove from doc.css every `@page` rule that page.css holds, with the comment about the page frame, after checking that the two copies are the same. A named page that only the tower document uses stays in doc.css, with the part of the comment that speaks of it. DocView.tsx imports page.css first, so the tower document does not change.
2. main.tsx: the comment names both printable views, `?doc=` and `?analysis=`.
3. Remove the header comment of analysis-check.ts, the comment about the ready flag in AnalysisPrint.tsx, and in e2e/analysis-pdf.spec.ts the header comment and those on local helpers.

Files: src/app/doc/doc.css, src/app/doc/page.css (optional), src/app/main.tsx, src/core/analysis-check.ts, src/app/trace/print/AnalysisPrint.tsx, e2e/analysis-pdf.spec.ts
