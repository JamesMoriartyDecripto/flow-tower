# 551-20c: the small drawing of a tile when the usual value is 0

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/Tiles.tsx lines 1-35, tests/trace-board-top.test.ts.
Reuse: the Drawing of Tiles.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

With free models every job costs 0: the drawing divides by 0 and its bars are NaN. When the usual is 0 and this job cost something, every bar has height 0.

1. Tiles.tsx, Drawing: with a usual of 0 no bar is cut and the scale is the largest bar; when all bars are 0 there is no drawing. A test in tests/trace-board-top.test.ts renders Tiles with renderToStaticMarkup for both cases: no `NaN`, and a bar with height above 0 in the second.

Skills: tests
Files: src/app/trace/board/Tiles.tsx, tests/trace-board-top.test.ts
