# 551-14d: a test that finds a function written twice

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read the import lines of the two source files, and tests/no-suppressions.test.ts for how a test walks the source. Search src/app/trace before writing anything new.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`percent` is in normal.ts:36 and replay.ts:68, `pct` in LaneEvent.tsx:11 and TimeBar.tsx:16; nothing but a review would notice the next one.

1. replay.ts imports `percent` from normal.ts, TimeBar.tsx imports `pct` from LaneEvent.tsx, and both lose their copies.
2. New tests/trace-one-home.test.ts, over the .ts and .tsx files of src/app/trace and its board folder: it fails, naming the files and the function, when two files hold the same top-level function (same parameters and body once spaces and the name are left out, as `function` or arrow `const`), and when a function under board/ is longer than 100 lines, except TimeChart. Both checks are plain functions with a small case of their own that must be caught.

Skills: tests
Files: src/app/trace/replay.ts, src/app/trace/TimeBar.tsx, tests/trace-one-home.test.ts+
