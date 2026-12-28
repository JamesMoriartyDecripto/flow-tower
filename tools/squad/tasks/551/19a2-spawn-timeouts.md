# 551-19a2: a time limit on three tests that start the CLI

Rules: English only; never touch secret files; edit only the files named below; no comment; no lint or type suppression; never rewrite or empty an existing test file.
Read tests/cli.test.ts lines 482-500, tests/cli-hints.test.ts lines 105-125, tests/squad-trace-steps.test.ts lines 165-185.
Reuse: the form of tests/cli.test.ts:114, `it('…', { timeout: 30_000 }, () => {`.
Verify: `run typecheck`, then `run test` on the three files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

CLAUDE.md asks an explicit timeout for a test that spawns the CLI. These three have none and pass the default 5 s when the machine is busy.

1. Add `{ timeout: 30_000 }` as second argument, and change nothing else, to: `--list names every example with its tower name` (tests/cli.test.ts), `marks a root: ../.. example and sorts it after the rest` (tests/cli-hints.test.ts), `starts the commit no earlier than the check ends, so the commit does not seem to last as long as the check` (tests/squad-trace-steps.test.ts).

Skills: tests
Files: tests/cli.test.ts, tests/cli-hints.test.ts, tests/squad-trace-steps.test.ts
