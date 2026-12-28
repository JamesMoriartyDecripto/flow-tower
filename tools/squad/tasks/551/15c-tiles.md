# 551-15c: the figures under the head are tiles

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/Tiles.tsx, src/app/trace/board/board.css.
Reuse: the frame of `.board .card` in board.css:25-29. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen at 1600x900: the five figures have no frame, their small drawings touch the card below, and at 390px each takes 130px of height.

1. board.css: `.tile` has the same border as a card and padding 10px 14px; `.tiles` has margin-bottom 14px and columns of at least 150px; `.tile-foot` has no fixed height, its line and drawing are aligned at the bottom and wrap when there is no room; the drawing stays inside the frame.

Skills: tests
Files: src/app/trace/board/board.css, src/app/trace/board/Tiles.tsx (optional)
