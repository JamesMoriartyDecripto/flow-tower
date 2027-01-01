# 588-4 01: one shape of a session for every program

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests, never a real path, project or person.
Read src/core/claude-log.ts, src/core/claude-job.ts, src/cli/record.ts, tests/claude-log.test.ts, tests/claude-job.test.ts, and `RecordedRun` in src/core/claude-job.ts.
Reuse: everything here exists; this step moves and widens it. No behaviour of `record claude-code` changes: the existing cases keep their expected values.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Codex, Pi and Hermes sessions become jobs too. Their readers must give the turns `claudeJob` already takes, and some of them do not know tokens, or do know the cost.

1. New file src/core/session-log.ts: move there the exported interfaces of claude-log.ts, renamed `SessionLog`, `SessionTurn`, `SessionRequest`, `SessionTool`. `SessionRequest`: `promptTokens`, `cachedTokens`, `outputTokens` become optional, and `cost?: number` (dollars) is new. `SessionTurn` gains `stopped?: boolean` (the program says the turn was interrupted or failed) and `totals?: { promptTokens?: number; cachedTokens?: number; outputTokens?: number; cost?: number }` (figures known for the turn and not for each request). claude-log.ts imports the types; no alias of the old names stays.
2. Rename src/core/claude-job.ts to src/core/session-job.ts and tests/claude-job.test.ts to tests/session-job.test.ts (create the new files with the whole content, delete the old ones). `claudeJob` becomes `sessionJob` and takes a new field `source: string`, used for the job's `source` and for the `source` of the event in `nodeOf`; `ClaudeSubagent` becomes `Subagent`.
3. In session-job.ts:
   - a figure of a run (the three token counts, and the new `cost`, also added to `RecordedRun`) is `turn.totals`'s when it has it; else the sum over the requests when the turn has at least one request and **every** request has that figure; else undefined. A missing one is never counted as 0;
   - `cost` of a request goes in its event's `data` only when known, under the key the store's readers already use for the cost of a call: look for it in src/core/trace-run.ts; if they read none, leave it out of the event;
   - outcome: `finish` when finished; `stopped` when `turn.stopped` or when it is not the last turn; else undefined.
4. src/cli/record.ts calls `sessionJob({ source: 'claude-code', … })`.
5. Append to tests/session-job.test.ts: a turn whose requests all have tokens and cost sums them; one request without cost leaves the run's cost undefined and its tokens summed; `totals` wins over the requests; a turn without requests and without totals has undefined figures; a last turn with `stopped: true` has outcome `stopped` and an end; the given `source` is the job's.

Files: src/core/session-log.ts+, src/core/session-job.ts+, src/core/claude-job.ts, src/core/claude-log.ts, src/cli/record.ts, tests/session-job.test.ts+, tests/claude-job.test.ts, tests/claude-log.test.ts (optional)
