# 588-4 15: the right parent for a nested subagent of Pi

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; invented ids and texts in the tests; change no existing expectation.
Read src/cli/pi-subagents.ts, src/core/hermes-log.ts (`HermesSession`, `totalsOf`), tests/record-sessions.test.ts, tests/hermes-log.test.ts.
Reuse: nothing new.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): nearly every subagent file of Pi is called `<run id>/run-0/session.jsonl`. `files.find` with `isSameFile` takes the first file with the same name and folder name, before the one with the exact path, so a subagent started by the second subagent was tied to the first.

1. src/cli/pi-subagents.ts: the parent is the file with the same resolved path; only when there is none, the one file with the same file name and folder name, and none when several have them. Replace `isSameFile` with one function that finds the parent among the files.
2. src/core/hermes-log.ts: the four token columns are `number | null`; when one is null, or they add up to 0, the three token figures are undefined.
3. Append cases. tests/record-sessions.test.ts: a Pi session with two subagents A and B, both in `run-0/session.jsonl`, and C started by B: C's run has B's run as parent. The same folder moved elsewhere, so that no path matches: A and B keep the main session as parent, and C, whose parent's name fits both, has none. tests/hermes-log.test.ts: a session of one turn with a null token column has undefined tokens.

Files: src/cli/pi-subagents.ts, src/core/hermes-log.ts, tests/record-sessions.test.ts, tests/hermes-log.test.ts
