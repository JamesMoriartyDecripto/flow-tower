# 551-15l: a long label stays in its tile

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (change the cases that assert the old words, append new ones).
Read src/app/trace/board/board.css, src/app/styles.css lines 253-256.
Reuse: `lib-stats` of styles.css, which board.css already adapts for the tiles. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen at 390px: `Runs that finished` runs out of its frame, because `lib-stats dt` never wraps.

1. board.css: in a tile the `dt` wraps (white-space normal, line-height 1.3), and in a phone width (the container query of 559px already in the file) its letter-spacing is .06em.

Skills: tests
Files: src/app/trace/board/board.css
