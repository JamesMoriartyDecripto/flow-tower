# 551-22b: the files are ordered by what the table shows

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/workRows.ts lines 60-112, tests/trace-work.test.ts lines 60-110.
Reuse: `again`, `objections`, `editRuns` of fileTable. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

In a job with more than 8 phases the files are ranked over all of them and then only the last 8 are shown, so the first row can be empty.

1. workRows.ts, fileTable: choose the phases first (with more than 8, the last 8 where any file was edited or named), then rank the files over those cells and leave out a file with nothing in them. `files` still counts them all. Correct the doc comment: the third order is by edits. A test in tests/trace-work.test.ts with 12 phases and a file edited only in the first two. The case `shows only the last eight phases…` may change its expected values only if a phase it left out had a file that is not listed.

Skills: tests
Files: src/app/trace/workRows.ts, tests/trace-work.test.ts, tests/trace-board-files.test.ts (optional)
