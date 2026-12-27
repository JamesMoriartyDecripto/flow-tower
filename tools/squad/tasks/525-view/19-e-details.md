# 525-view 19e: details and controls without overlaps

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Details,EventDetails,TimeBar,BarControls}.tsx, src/app/trace/{trace.css,opened.ts,store.ts}, src/app/App.tsx where TimeTower is drawn.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts, tests/trace-share.test.ts and tests/trace-words.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser each number is 40px to the right of its label (the default margin of dd), the button that shrinks the bar covers the end of the dates, legend entries touch each other, and the tower shows through behind the analysis.

1. In trace.css: `.figures dd` and `.figures dt` have margin 0; `.legend-key` is a wrapping flex row with gap 4px 12px; `.bar-controls` has 42px of padding on the right, the width of the shrink button; `.trace-detail > .panel-scroll` ends above the corner mark (padding-bottom 14px).
2. The job select shows short labels: "flow-tower #525" for a numeric job, "flow-tower · name" for another, in a pure `jobLabel` in src/app/trace/words.ts with a test. When there are opened files (`opened` of the store) they are a second optgroup, "Opened files", after "This machine", and choosing one shows it. The select is there when there is more than one job in all.
3. App.tsx draws TimeTower only when the space is 'trace', so nothing moves behind the analysis.

Files: src/app/trace/trace.css, src/app/trace/BarControls.tsx, src/app/trace/words.ts, src/app/App.tsx, src/app/trace/store.ts (optional), src/app/trace/opened.ts (optional), tests/trace-words.test.ts, tests/trace-share.test.ts (optional)
