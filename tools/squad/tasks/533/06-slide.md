# 533 06: the lanes slide

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Lanes.tsx, src/app/trace/LaneEvent.tsx, src/app/trace/Playhead.tsx, src/app/trace/barModel.ts, src/app/trace/bar.css lines 100-230, e2e/trace.spec.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): after the steps before, the lanes are the last part React redraws at every frame of a scroll.

1. Lanes.tsx: inside each `.clip` a div `.layer` holds the gaps and the events, placed as shares of a `drawn` range in place of `range`. `.clip` keeps its size and hides what overflows; shareAt and the lasso keep using its box.
2. `drawn` is React state, first drawnRange(range). It becomes drawnRange(current range) when `settled` changes, or when the live range is no longer drawnStill.
3. Lanes no longer subscribes to `range`. A function `slide()` reads the live range and writes `width` and `transform: translateX(…%)`, from layerStyle, on every `.layer` under the root. It runs in a useTrace.subscribe callback when the range changed, and in a useLayoutEffect after each render, so a redraw never shows a jump.
4. The width in pixels of an event, for titles and strips, is its width at the settled range: `width` in the layer times the layer's width in pixels at `settled`.
5. bar.css: `.layer { position: absolute; inset: 0 auto 0 0; will-change: transform; }`, and `.ev-title { position: sticky; left: 0; }` when it does not break its cut with an ellipsis.
6. e2e/trace.spec.ts, one test: zoom in with the plus of the wheel or a phase click, note the box of an event, send one horizontal wheel over the lanes, and expect the box to move sideways by the wheel's distance within 3 px and its button to be the same DOM node (keep an element handle and check isConnected). You cannot run Playwright.

Files: src/app/trace/Lanes.tsx, src/app/trace/bar.css, e2e/trace.spec.ts, src/app/trace/LaneEvent.tsx (optional), src/app/trace/barModel.ts (optional), tests/trace-lanes.test.ts (optional)
