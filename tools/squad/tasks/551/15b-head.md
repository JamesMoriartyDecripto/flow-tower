# 551-15b: the head of the board, in the style of the app

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/Head.tsx, src/app/trace/board/board.css, src/app/styles.css lines 1-66, src/app/trace/trace.css lines 250-275, src/app/trace/charts.css lines 80-105.
Reuse: the class `title` (styles.css:52) and the rule `.trace-charts h1` (charts.css:86) for titles; the class `link` (trace.css:259) for a button that reads as a link; `.board .card` (board.css) for the frame. Search src/app/styles.css before writing a rule: Flow Tower has its own style, and this page follows it.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen at 1600x900: the head has no frame, the list on the right has the browser's own margins and takes 350px for three items, and `Open … in the tower` and `Show 3 more` look like plain text.

1. Head.tsx: `What to improve` has the class `title`, and the two buttons have the class `link`. The h1 stays as the app writes it.
2. board.css: `.head` joins the selector of the rule that frames `.board .card`, so the frame is written once, and has margin-bottom 14px; `.answer` is 500 17px var(--ui) with line-height 1.35, not the display font; every p, ol and li in the head has margin 0, with 8px between two items; ol has padding-left 22px.

Skills: tests
Files: src/app/trace/board/Head.tsx, src/app/trace/board/board.css, tests/trace-board-top.test.ts (optional)
