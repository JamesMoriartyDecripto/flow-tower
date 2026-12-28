# 551-20d: blue means edited in the table of files

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/FilesChart.tsx lines 18-80, src/app/trace/workRows.ts lines 64-100, tests/trace-board-files.test.ts, tests/trace-work.test.ts.
Reuse: `edits` of a FileCell, already counted by fileTable. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The key says blue is `runs that edited it`, but a cell with only objections is blue too, because the shade and the third order of the files count `runs`, which also holds the runs that only objected.

1. FilesChart.tsx, fill(): the shade follows `cell.edits`; a cell with 0 edits has the fill of an empty cell and keeps its circles and its click.
2. workRows.ts, fileTable: the third order counts `edits`, as its comment says. A test for each.

Skills: tests
Files: src/app/trace/board/FilesChart.tsx, src/app/trace/workRows.ts, tests/trace-board-files.test.ts, tests/trace-work.test.ts
