# 586 01: the PDF button of Analysis stands beside the jump buttons

Rules: English only; edit only the files named below; no new comment.
Read src/app/trace/Analysis.tsx lines 60-100, src/app/trace/AnalysisPdf.tsx, src/app/trace/charts.css lines 1-85, src/app/trace/trace.css lines 296-312, e2e/analysis.spec.ts lines 55-62 and 158-185, e2e/fixtures.ts, e2e/analysis-pdf.spec.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: design, tests

Why (#586): the full browser suite found two faults of #574. The PDF button is inside `nav.jump`, which is the navigation of the page, so it is one more jump button without a section, and on a narrow screen it scrolls away with them. Its text is drawn at 11 px at 683x384, under the 12 px the page promises.

1. Analysis.tsx: a row `div.jump-row` holds `nav.jump` (the section buttons and the count of events) and, beside it, `AnalysisPdf`. The selection stays below, in `.jump-block`.
2. charts.css: `.jump-row` is a flex row with the items centred and a gap of 10px. `nav.jump` takes the free width, may shrink to 0 and keeps its own horizontal scroll. The PDF button never shrinks and stays at the right edge. The buttons of `.analysis-pdf` have a font size of 12px. The row looks as it does now on a wide screen.
3. e2e/analysis.spec.ts, in the group at 683x384: the PDF button is in the viewport, whole, without scrolling the row (`toBeInViewport({ ratio: 1 })`). The two failing tests stay as they are.

Files: src/app/trace/Analysis.tsx, src/app/trace/charts.css, e2e/analysis.spec.ts
