# 551-20b: the advice names the agent

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/improve.ts lines 26-52, tests/trace-board-improve.test.ts lines 25-52.
Reuse: `joinNames` of improve.ts. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

With one agent the page says `Raise the answer limit of it, or give it less to read.`

1. improve.ts, cutImprovement: always `Raise the answer limit of ${joinNames(agents)}`, then `or give it less to read` for one agent and `or give them less to read` for more. The expected texts of tests/trace-board-improve.test.ts that say `of it` change to the name of the agent, nothing else in them.

Skills: tests
Files: src/app/trace/board/improve.ts, tests/trace-board-improve.test.ts
