# 534 18: Analysis on a small screen or a zoomed page

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/settings.ts lines 190-215, src/app/trace/charts.css, src/app/trace/Analysis.tsx, src/app/trace/AnalysisAnswers.tsx (the table of the nodes), src/app/trace/frames.ts, src/app/trace/TraceSpace.tsx lines 15-60, tests/trace-frames.test.ts lines 1-60.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): measured in the browser on a 1366x768 screen. The interface shrinks to 70% in a small window, so a page zoom of 200% makes the text of Analysis only 1.4 times larger; the time bar keeps 38% of the height, and 134 px are left to read; on a very wide window the table of the nodes spreads over 2800 px.

1. settings.ts, applyTypography: also sets `--read-scale`, the chosen interface size divided by the size in use, never under 1.
2. charts.css: `.trace-charts .panel-scroll` has `zoom: var(--read-scale, 1)`, so its text follows the browser's zoom, and it is a size container (`container: analysis / inline-size`). Every width rule of Analysis becomes a container query on it, none a media query: three columns from 1100px, two from 700px, one under that.
3. Under 560px of the container the table of the nodes becomes cards: the head is hidden from sight, each row is a block with the node's name first, and each value has its column's name before it (a `data-label` on each cell). The bars put the name above the track.
4. Wide windows: a card is at most 760px wide, the table of the nodes 1100px, an SVG chart 640px; the columns start at the left.
5. frames.ts: in the Analysis space, when the window is under 700px high, the time bar takes at most 0.3 of it, both in framesOf and in frameBounds (a new optional argument, passed by TraceSpace). In the Trace space nothing changes.
6. The row of the jump buttons never wraps: it scrolls sideways, with the count of the events last. When the container is under 700px wide its padding is 4px and the answer is 28px.
7. Every button and summary of Analysis is at least 24px high.
8. Tests: the bounds of the bar at 548, 699 and 700 px in both spaces; the value of --read-scale from a pure function `readScale(chosen, used)`.

Files: src/app/settings.ts, src/app/trace/charts.css, src/app/trace/Analysis.tsx (optional), src/app/trace/AnalysisAnswers.tsx, src/app/trace/frames.ts, src/app/trace/TraceSpace.tsx, tests/trace-frames.test.ts, tests/settings.test.ts (optional), tests/trace-answers.test.ts (optional)
