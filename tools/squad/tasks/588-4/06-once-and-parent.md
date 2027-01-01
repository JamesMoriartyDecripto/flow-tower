# 588-4 06: a Hermes message counts once, and a subagent has its parent

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests.
Read src/core/hermes-log.ts, src/cli/hermes-store.ts, src/core/session-job.ts, src/cli/record.ts (`recordSession`), tests/hermes-log.test.ts, tests/session-job.test.ts.
Reuse: `spawnedBy` in src/core/session-job.ts, the map from a subagent to the run that started it. Nothing exists for the repeated rows.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): on a real database Hermes writes a message again when it shortens the context. The copy is a new row with the same `message_uid` in the same session, often with a shortened text, so one tool call was counted twice. And the runs of Hermes subagents had no parent, because no tool call names them.

1. src/core/hermes-log.ts: `HermesMessage` gains `message_uid?: string | null` (older databases have no such column). Before anything else `readHermesSession` keeps only the first row of each `message_uid`, in the order given; rows without one are all kept. A tool call id is kept once in the whole session, and the first `tool` row with a `tool_call_id` is its result: today a later one overwrites it.
2. src/core/session-job.ts: `Subagent` gains `parent?: { id: string; at: number }`: the id of the session or subagent that started it (`'main'` for the main one) and when, in milliseconds. A subagent that no tool call names and that has a `parent` gets as `parentId` the last turn of that parent's log that started at or before `at`; none when there is no such turn.
3. src/cli/hermes-store.ts gives `parent` to each subagent: `'main'` when its `parent_session_id` is the session asked for, else that id; `at` from the child's `started_at` (seconds), which `HermesSession` gains.
4. src/core/session-job.ts: `project` becomes `string | null`, as in `RecordedJob`; src/cli/record.ts passes it as it is, without the empty text and the second assignment.
5. Append cases, changing no existing one: a message repeated with the same uid and a shorter text gives one tool call with the first text, and one request; two rows without a uid are both kept; a second result for the same call does not replace the first; a child and a grandchild read by `readHermes` have as parent the right turn of the right session, with a parent of two turns; a child older than every turn has none.

Files: src/core/hermes-log.ts, src/cli/hermes-store.ts, src/core/session-job.ts, src/cli/record.ts, tests/hermes-log.test.ts, tests/session-job.test.ts
