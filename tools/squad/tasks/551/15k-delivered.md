# 551-15k: Delivered only when it is

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (change the cases that assert the old words, append new ones).
Read src/app/trace/judge.ts, src/app/trace/board/headline.ts, tests/trace-board-improve.test.ts lines 100-160, tests/trace-judge.test.ts.
Reuse: judge() of judge.ts, which already tells a merge, a gate and a last check apart. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser on a job still being built: the head says `Delivered`, because its last check passed. judge() answers yes for a merge, for a gate that passed and for a check alone, and headline() has one word for the three.

1. judge.ts: a yes also says what proves it, `proof: 'merge' | 'gate' | 'checks'`; the answers and their lines stay as they are, since the voice reads them.
2. headline.ts: `Delivered` (good) for merge, `Ready to merge` (good) for gate, `Checks passed` (none) for checks, whose line ends with `No gate or merge is recorded.` The line of the gate no longer starts with `Ready to merge:` after that word: `Every check of the gate passed. No merge is recorded.` in the head only. Tests for the three.

Skills: tests
Files: src/app/trace/judge.ts, src/app/trace/board/headline.ts, tests/trace-board-improve.test.ts, tests/trace-judge.test.ts, tests/trace-board-top.test.ts (optional)
