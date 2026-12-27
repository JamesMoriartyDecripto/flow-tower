# 525-view 19f: small windows

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TraceSpace,Details,TimeBar}.tsx, src/app/trace/{frames.ts,trace.css,charts.css}, src/app/hud/phone.css.
Verify: `run typecheck`, `run test` on tests/trace-frames.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): at 390 by 844 the details and the time bar cover almost the whole tower, and the bar's controls run out of the window.

1. A pure `compact(view: Viewport): boolean` in frames.ts: under 900px of width or 520px of height, with tests at the limits. When it is true, `main` has the class `compact`, no FrameEdge is drawn, and at most one of the two frames is open: opening one shrinks the other, and going compact shrinks the details. The rule lives in the store or in a pure function, with a test.
2. In trace.css `.trace.compact`: the open frame is a sheet at the bottom, over the full width, at most calc(55 * var(--vh)) high; the two corner icons stay reachable and never cover each other or the sheet; `.bar-controls` wraps on more lines; `.who` and the empty cells beside the ruler and the overview are 84px wide. The analysis fills the window above the bar, or the whole window when the bar is shrunk.
3. `.trace.compact .jump` stays on one line and scrolls sideways.

Files: src/app/trace/frames.ts, src/app/trace/TraceSpace.tsx, src/app/trace/trace.css, src/app/trace/charts.css (optional), src/app/trace/Details.tsx (optional), src/app/trace/TimeBar.tsx (optional), tests/trace-frames.test.ts
