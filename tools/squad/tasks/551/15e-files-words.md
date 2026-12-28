# 551-15e: the words in the cells of the files

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/FilesChart.tsx lines 40-85, tests/trace-board-files.test.ts.
Reuse: `countOf` of src/app/trace/words.ts. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser: `1 edits`, and `0 edits` in a cell that only has an objection; the tooltip says `edited by 1 runs, 1 objections`.

1. FilesChart.tsx, Cell: the text is `1 edit`, `3 edits`, and nothing when there is no edit; the tooltip uses countOf and leaves out a part that is zero. The text is centred in the height of the cell, on the line of the file name.
2. tests/trace-board-files.test.ts: cases for one edit, for an objection with no edit, and for the tooltip.

Skills: tests
Files: src/app/trace/board/FilesChart.tsx, tests/trace-board-files.test.ts
