# 551-15i: titles and buttons of Analysis are those of the app

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/chartParts.tsx, src/app/trace/Analysis.tsx lines 85-115, src/app/trace/charts.css lines 60-110, src/app/trace/board/board.css, src/app/styles.css lines 50-60.
Reuse: the classes `title` (styles.css:52) and `chip clickable` (styles.css:55-56). Never copy a rule of styles.css: use its class. Search src/app/styles.css before writing a rule: Flow Tower has its own style, and this page follows it.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The titles of the cards are white, in another font than every other title of Flow Tower, and the buttons of the jump row have a style of their own.

1. chartParts.tsx: the h2 of Card has the class `title`; charts.css drops its own font and colour for `.card h2` and keeps the size at 13px with line-height 1.4 and letter-spacing .08em, so a long question stays readable.
2. Analysis.tsx: the buttons of the jump row have the classes `chip clickable`, at least 24px high and with text of at least 12px; charts.css drops `.jump button`, and the jump row has the background of the panel, not a darker band.

Skills: tests
Files: src/app/trace/chartParts.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-charts.test.ts (optional), tests/trace-board.test.ts (optional), tests/trace-board-more.test.ts (optional)
