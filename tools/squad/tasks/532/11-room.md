# 532 11: the tower stands in the room the panels leave

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/scene/hudFrame.ts lines 1-60, src/app/trace/useTraceFrame.ts, src/app/trace/framing.ts, src/app/trace/frames.ts, tests/hud-frame.test.ts, tests/trace-frames.test.ts (its imports and the tests about limits), tests/trace-camera.test.ts lines 1-40, src/app/trace/TraceSpace.tsx lines 25-95. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/hud-frame.test.ts and every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): the replay feed covers the 3D tower. freeRect does not know the feed; and with wide details less than 30% of the window is left, so it gives up and uses the whole canvas.

1. hudFrame.ts, freeRect: `.trace-feed` limits the right side, as `.inspector` does; when it is a sheet it limits only the bottom, with the other sheets.
2. freeRect gets a third parameter `minShare = 0.3` in place of the constant of its last check. useTraceFrame passes 0.12, exported from framing.ts as `MIN_FREE`. The Tower tab keeps 0.3.
3. framing.ts: the camera looks from a corner, so a floor is as wide on screen as `width * cos + depth * sin` of the camera's angle around the vertical (from DIRECTION x and z, normalized), not as its width. Use that, in one function `seenWidth(width, depth)`, for the whole job and for one phase.
4. frames.ts: on a window that is not compact, details and feed together, when both are open, leave at least 20% of the window to the tower: the largest share of each is also at most 0.8 minus the other's present share. A saved pair that is too wide is cut the same way, the feed first, never under its minimum. framesOf and frameBounds learn which frames are open through one optional last argument, `shrunk`; frameBounds also needs the present shares. TraceSpace.tsx passes them.
5. Tests: freeRect with details and feed; with 28% left and minShare 0.12, and the whole canvas with the default; the feed as a sheet; seenWidth of a square floor and of a long one; frames: details at 0.6 and feed at 0.4 leave 20%, a shrunk feed gives details its full limit.

Files: src/app/scene/hudFrame.ts, src/app/trace/useTraceFrame.ts, src/app/trace/framing.ts, src/app/trace/frames.ts, tests/hud-frame.test.ts, tests/trace-frames.test.ts, tests/trace-camera.test.ts, src/app/trace/TraceSpace.tsx
