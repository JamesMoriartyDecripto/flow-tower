# 551-22a: one huge job does not flatten the drawing of a tile

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/Tiles.tsx lines 8-36, the Tiles cases of tests/trace-board-top.test.ts.
Reuse: `cutAt` of Drawing in Tiles.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser: with earlier jobs of $3 beside a usual of $0.6, all the bars of Cost are a few pixels high. A bar above `cutAt` is drawn cut, but its full value still sets the scale.

1. Tiles.tsx, Drawing: with a usual above 0 the scale is the smaller of `cutAt` and the largest of the bars and the usual, so a cut bar fills the height; with a usual of 0 nothing changes. A test in tests/trace-board-top.test.ts: usual 1, bars 1, 1 and 50; the cut bar has the full height and the others 1/2.6 of it.

Skills: tests
Files: src/app/trace/board/Tiles.tsx, tests/trace-board-top.test.ts
