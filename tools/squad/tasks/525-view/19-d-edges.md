# 525-view 19d: edges that can be dragged

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TraceSpace,FrameEdge}.tsx, src/app/trace/frames.ts, src/app/trace/trace.css, src/app/trace/charts.css.
Verify: `run typecheck`, `run test` on tests/trace-frames.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): FrameEdge and frames.ts exist, but nothing draws the edges, and the CSS still has fixed sizes.

1. TraceSpace puts `frameVars(framesOf(view, shares))` as the inline style of its `main`, where view is the window size kept in state on resize. In trace.css `--trace-bar` is `var(--frame-time)` (still 0px when the bar is shrunk) and `.trace-detail` is `var(--frame-details)` wide.
2. TraceSpace draws two FrameEdge: `axis="x"`, label "Width of the details", on the right side of the details (only in the trace space and when the details are not shrunk), `grow={1}`; `axis="y"`, label "Height of the time bar", on the top side of the bar (when it is not shrunk), `grow={-1}`. A new size in pixels is saved as a share of the window with setShare, inside frameBounds; a double click saves the share of DEFAULT_SHARES.
3. `.frame-edge` is absolute, 8px thick and centred on the side, with cursor ew-resize or ns-resize, touch-action none, and an orange 2px line on hover, on focus and while dragged.

Files: src/app/trace/TraceSpace.tsx, src/app/trace/trace.css, src/app/trace/FrameEdge.tsx (optional), src/app/trace/frames.ts (optional), tests/trace-frames.test.ts (optional)
