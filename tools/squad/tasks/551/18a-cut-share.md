# 551-18a: the share of the cut answers is of the whole cost

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/tries.ts lines 30-55, tests/trace-board-tries.test.ts.
Reuse: `costOf` of src/app/trace/stats.ts, the cost of the runs that the tile Cost and the flow use. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Checked against the database: on a job of $3.18 with $0.31 of cut answers the page says 13%, and it is 10%. cutCost() divides by the cost of the calls that record one, and many runs of that job have a cost and no calls.

1. tries.ts, cutCost: the share is over `costOf(events).known`; undefined when that is undefined or 0. A test in tests/trace-board-tries.test.ts with a run that has a cost and no calls beside one with a cut call.
2. The change of tries.ts and of tests/trace-board-tries.test.ts is already in the working tree: check it and keep it. Three old cases fail because their runs have calls with a cost and no `cost` of their own, which a real record always has. Give each run of those cases a `cost` equal to the sum of its calls, and change no expected value: tests/trace-board-improve.test.ts (`proposes a higher limit when two calls were cut`, `proposes it for one cut call whose run was lost`) and tests/trace-board-top.test.ts (`shows the cut share with its loss when a limit is recorded`).

Skills: tests
Files: src/app/trace/board/tries.ts, tests/trace-board-tries.test.ts, tests/trace-board-improve.test.ts, tests/trace-board-top.test.ts
