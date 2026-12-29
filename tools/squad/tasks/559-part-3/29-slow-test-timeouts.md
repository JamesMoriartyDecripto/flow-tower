# 559-29: slow tests get the time they need on a busy computer

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; change no assertion.
Read tests/squad-trace-steps.test.ts (lines 100 to 200), tests/trace-file.test.ts (lines 120 to 135).
Verify: `run test` on the two files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

These tests start processes or pack 100 MB, take 1 to 3 seconds alone, and pass the default 5 seconds when the full check loads the computer. That turned three green steps red.

1. tests/squad-trace-steps.test.ts: every test in `steps.sh records its checks and commits (#525)` gets `{ timeout: 60_000 }`, the one with 30_000 too.
2. tests/trace-file.test.ts: `refuses a file that unpacks to more than 100 MB, though it is small packed` gets `{ timeout: 30_000 }`.

Files: tests/squad-trace-steps.test.ts, tests/trace-file.test.ts
