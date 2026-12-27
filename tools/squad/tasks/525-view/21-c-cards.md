# 525-view 21c: figures, heat and texts that read well

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,AnalysisWork,RawText}.tsx, src/app/trace/{workRows.ts,charts.css,trace.css}, src/app/styles.css where .md-view is, tests/trace-work.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-work.test.ts and tests/trace-charts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the figures of the Overview are a long bare list, the numbers on the brightest cells of the files table cannot be read, a file named with a line ("run.mjs:321") is counted as another file, scrolled text shows through the row of section buttons, and a prompt's headings are 24px high in a narrow panel.

1. charts.css: `.trace-charts .figures` is a grid of repeat(auto-fit, minmax(110px, 1fr)) with gap 12px and margin 0 0 14px, each value over its label, the value 600 22px var(--ui), the label 12px in var(--dim), dd and dt without margin; `.jump` has var(--bg) as background; `ul` inside a card has no bullets, no padding.
2. In the files table the tint of a cell goes from 12% to at most 45% of TONE.edit, so white numbers stay readable, and the numbers are centred. fileTable counts an objection's file without a final `:12` or `:12-30`, with a test.
3. In trace.css, inside `.raw-text`: `.md-view` has no padding and 13px text, its h1, h2 and h3 are 600 14px var(--ui) with margin 10px 0 4px; `pre` wraps, 12px var(--mono), max-height 320px with its own scroll; its button looks like the links of `.trail`.

Files: src/app/trace/charts.css, src/app/trace/trace.css, src/app/trace/workRows.ts, src/app/trace/AnalysisWork.tsx, src/app/trace/Analysis.tsx (optional), src/app/trace/RawText.tsx (optional), tests/trace-work.test.ts
