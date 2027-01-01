# 588-4 07: what the review found

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an **exported** symbol; invented names in the tests; change no existing case.
Read src/core/session-log.ts, src/core/codex-log.ts, src/core/hermes-log.ts, src/core/session-job.ts, src/cli/hermes-store.ts, src/server/history/db.ts (`DISABLED_MESSAGE`), tests/hermes-log.test.ts.
Reuse: `partsOf` and `textsOf` of src/core/session-log.ts. Nothing else to add.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the review of the final commit found one rule written twice, comments the code standards do not allow, a message about another feature, and a 0 where nothing was counted.

1. src/core/session-log.ts: `textsOf(parts, type = 'text')`. src/core/codex-log.ts uses it, with `partsOf`, and loses its own `textsOf`.
2. Remove the doc comments of the functions that are not exported and that this branch added: `firstOfEachUid` and `argumentsOf` in src/core/hermes-log.ts, `figureOf` and `parentRun` in src/core/session-job.ts, `rowsOf` in src/cli/hermes-store.ts, and any other the same search finds in these files (`git diff origin/main` is not available to you: look at every comment above a function without `export`). That Hermes writes a message again with the same `message_uid` is said in the doc of the exported `readHermesSession`.
3. src/cli/hermes-store.ts: no `SessionRow`, use `HermesSession`. Without node:sqlite the error is `a Hermes session needs Node 22.13 or later`, not `DISABLED_MESSAGE`.
4. src/core/hermes-log.ts `totalsOf`: when the four token columns add up to 0, or are null, the three token figures are undefined; the cost keeps its own rule.
5. Append to tests/hermes-log.test.ts: a session of one turn with all token columns at 0 has undefined tokens; one with only output tokens keeps its three figures.

Files: src/core/session-log.ts, src/core/codex-log.ts, src/core/hermes-log.ts, src/core/session-job.ts, src/cli/hermes-store.ts, tests/hermes-log.test.ts
