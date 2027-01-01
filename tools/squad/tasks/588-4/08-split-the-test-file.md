# 588-4 08: one test file for the sessions of Codex, Pi and Hermes

Rules: English only; edit only the files named in `Files:`; TypeScript strict; no case is lost, renamed or weakened.
Read tests/record-cli.test.ts in full, tests/fixtures/clean-env.ts.
Reuse: the helpers of tests/record-cli.test.ts (`caseFolders`, `lines`, `at`, `flow`, `storedJob`, `NOW` and what they need).
Verify: `run check`; `finish` with the output, the number of cases before and after, and a `Known gaps:` line.
Skills: tests

Why (#588): tests/record-cli.test.ts has 568 lines, past the 400 of the code standards.

1. New file tests/fixtures/record-cli.ts: the helpers that both test files use, moved there and exported. Each test file keeps its own temporary root, removed at its end.
2. New file tests/record-sessions.test.ts: the whole `describe('record codex, pi and hermes (#588)')` with `codexLog`, `piLog` and `hermesHome`, moved as they are. The Pi case now expects the exact cost, 0.006 (`toBeCloseTo`), instead of only not null.
3. tests/record-cli.test.ts keeps every other case, and is under 430 lines.

Files: tests/fixtures/record-cli.ts+, tests/record-sessions.test.ts+, tests/record-cli.test.ts
