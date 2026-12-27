# 525-view 18a: frames of any size

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TraceSpace,Details,TimeBar}.tsx, src/app/trace/trace.css, src/app/settings.ts, prototypes/run-trace/src/layout.js.
Verify: `run typecheck`, `run test` on tests/trace-frames.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/frames.ts, pure: the sizes for a window and the saved shares, with tests at the limits. Heights and widths in CSS use var(--vh) and var(--vw), as the HUD does.
2. The edge between the details and the tower, and the edge over the time bar, can be dragged and moved with the arrows (role separator, aria-valuenow). A double click gives the usual size. Sizes are kept as shares of the window, so they follow the monitor.

Files: src/app/trace/frames.ts+, src/app/trace/FrameEdge.tsx+, src/app/trace/TraceSpace.tsx (optional), src/app/trace/Details.tsx (optional), src/app/trace/TimeBar.tsx (optional), src/app/trace/trace.css (optional), src/app/settings.ts (optional), tests/trace-frames.test.ts+
