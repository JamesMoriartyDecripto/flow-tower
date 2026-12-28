# 551-15c: the figures under the head are tiles, in the style of the app

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/Tiles.tsx, src/app/trace/board/board.css, src/app/styles.css: the rules of `lib-stats`.
Reuse: `lib-stats` of styles.css, the figures of the tower card (small label in the display font, figure in amber): used as it is, never copied; the rule that frames `.board .card` and `.head`, by adding `.tile` to its selector. Search src/app/styles.css before writing a rule: Flow Tower has its own style, and this page follows it.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen at 1600x900: the five figures have no frame and a style of their own, their small drawings touch the card below, and at 390px each takes 130px of height.

1. Tiles.tsx: a tile is a `dl` with the class `lib-stats`, its label in `dt` and its figure in `dd`, so font and colours come from styles.css. board.css has only what differs: one column, `dt` at 12px and `dd` at 26px, and loses `.tile-value` and the fonts of `.tile`.
2. board.css: `.tile` joins the selector of the rule that frames a card; `.tiles` has margin-bottom 14px and columns of at least 150px; `.tile-foot` has no fixed height and wraps when there is no room; the drawing stays inside the frame.

Skills: tests
Files: src/app/trace/board/board.css, src/app/trace/board/Tiles.tsx, tests/trace-board-top.test.ts (optional)
