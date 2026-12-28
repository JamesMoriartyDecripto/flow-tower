# 551-17a: the row on top and the titles of the head

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/charts.css lines 1-110, src/app/trace/board/board.css.
Reuse: `--panel-solid` of src/app/styles.css:10; the rule of charts.css that sizes `.card h2`. Search src/app before writing a rule or a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after, the lead runs the browser tests.

Seen in the browser: on a phone the cards show through the row of buttons that stays on top; `What to improve` is 11px while the titles of the cards are 13px; the small drawings of the five tiles are at different heights.

1. charts.css: `.jump-block` has the background `var(--panel-solid)`; the rule that sizes the title of a card also covers `.head h2`.
2. board.css: `.tile-foot` goes to the bottom of its tile (margin-top auto, padding-top 6px).

Skills: tests
Files: src/app/trace/charts.css, src/app/trace/board/board.css
