# 551-19a: what the late review rounds cost, when a cost is unknown

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/improve.ts, the function lateImprovement; reviewRounds in src/app/trace/chartRows.ts lines 45-75; tests/trace-board-improve.test.ts lines 55-110.
Reuse: `costOf` of src/app/trace/stats.ts, already used for the cost of one round. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Two wrong figures. A late round whose cost is not recorded counts as $0, so the page says `It cost $0.000`. A run that failed and has a verdict is in `runs` and in `lost`, so it counts as two answers.

1. improve.ts, lateImprovement: when no late round has a known cost, the sentence is `None of its objections was fixed.` (`None of their …` for many); when only some have one, the cost is written `at least $0.050`.
2. improve.ts, lateImprovement: the answers are the runs that did not fail plus the lost ones. A test for each case, and every existing sentence stays the same.
3. All of this is already in the working tree with its tests, and is right: keep it. One case is missing: a late round where one run has a cost and another has none (`round.cost.unknown` above 0) must say `at least` too. Add it, with its test.

Skills: tests
Files: src/app/trace/board/improve.ts, tests/trace-board-improve.test.ts
