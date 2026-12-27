# 532 03: a third frame

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/frames.ts, src/app/trace/FrameEdge.tsx, src/app/trace/TraceSpace.tsx, src/app/trace/Details.tsx lines 1-60 (FrameToggle), src/app/trace/trace.css, src/app/trace/useTraceFrame.ts (PANELS only), tests/trace-frames.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): the feed needs a place on the right that can be resized and shrunk like the other frames.

1. frames.ts: a frame `feed`, its width a share of the window, at least 240 px, at most 0.4, usual 0.24. A saved value without `feed` keeps its other shares and takes the usual one. On a compact window it starts shrunk, and opening one frame shrinks the others, for three frames as for two. Z shrinks and restores all three.
2. New src/app/trace/ReplayFeed.tsx, for now only `<section className="panel trace-feed" aria-label="Replay feed">` with FrameToggle and the heading `Replay`. TraceSpace.tsx shows it only in the trace space, on the right, from the top of the details to the top of the time bar, with its FrameEdge on the left side. FrameToggle says `Hide the feed` and `Show the feed`.
3. trace.css: the frame, its compact form as a sheet, and the 3D tower framed between the two panels: add `.trace-feed` to PANELS in useTraceFrame.ts.
4. Tests in tests/trace-frames.test.ts: the limits of the new frame; the saved value without it; one sheet at a time with three frames.

Files: src/app/trace/frames.ts, src/app/trace/ReplayFeed.tsx+, src/app/trace/TraceSpace.tsx, src/app/trace/Details.tsx, src/app/trace/trace.css, src/app/trace/useTraceFrame.ts, tests/trace-frames.test.ts, src/app/trace/FrameEdge.tsx (optional)
