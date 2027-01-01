# 588-4 12: the subagents of Codex

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; invented names, ids and texts in the tests.
Read src/core/codex-log.ts, src/core/session-job.ts (`spawnedBy`, `eventsOf`), src/cli/pi-subagents.ts (the model for the new file), src/cli/record.ts (`fromFile`, `PROGRAMS`), tests/codex-log.test.ts, tests/session-job.test.ts, tests/record-sessions.test.ts.
Reuse: `SessionTool.agentId` and `spawnedBy`, which already tie a subagent to the turn whose tool started it; `Subagent`. No new way to find the parent.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): a live run of Codex 0.180 showed that each subagent has a session file of its own, which was not read.

What Codex writes:
- every line has a whole number `ordinal`, growing from 0;
- in the session that starts a subagent, an `item_completed` whose item is `{ "type": "SubAgentActivity", "id", "kind": "started", "agent_thread_id": "<id of the subagent's session>", "agent_path": "/root/cart" }`; later one with `kind` `completed`, and no more about it;
- the subagent's file is under the same sessions folder, `<sessions>/<year>/<month>/<day>/rollout-<time>-<agent_thread_id>.jsonl`, maybe on another day;
- its first line is its own `session_meta`, with `payload` `{ id, cwd, parent_thread_id, agent_path, agent_role, subagent_history_start_ordinal }` (`agent_role` may be null). After it come lines copied from the parent, a second `session_meta` and a turn that looks aborted among them: all the lines with an `ordinal` lower than `subagent_history_start_ordinal`, but the first, are copies;
- the task given to a subagent is encrypted: its turn has no `UserMessage`.

1. src/core/codex-log.ts: after the first `session_meta`, a line whose `ordinal` is a number lower than its `subagent_history_start_ordinal` is skipped. A `SubAgentActivity` of kind `started` is a tool named `subagent`, input `{ agent: agent_path }`, `agentId` the `agent_thread_id`, done, not failed; the other kinds add nothing.
2. src/core/session-job.ts: a turn with an empty prompt has no `input` event.
3. New file src/cli/codex-subagents.ts, `codexSubagents(file: string, log: SessionLog, readText: (path: string) => string): Subagent[]`: for each `agentId` among the tools of the log, the file under the sessions folder (three folders above the file) whose name ends with `-<agentId>.jsonl`, read with `readCodexLog`; then the same for the subagents it started; each once. `id` the agent id, `type` the `agent_role` when it is a text, else `'subagent'`, `description` the last part of `agent_path`. A file that is not there is left out. An `agentId` that is not made only of letters, digits and dashes is left out. List the folder once, not for each subagent; only files at the depth year/month/day count.
4. src/cli/record.ts: `codex` uses it; change `fromFile` so that the search for subagents also receives the log.
5. Tests: the reader (copied lines skipped, a started subagent is a tool with its `agentId`, a completed one adds nothing); an empty prompt gives no `input` event; through the command, a Codex session with a subagent on the day after and one that subagent started: three agents, each run with the parent that started it, no run for the copied turn, and a missing file leaves the session recorded.

Files: src/core/codex-log.ts, src/core/session-job.ts, src/cli/codex-subagents.ts+, src/cli/record.ts, tests/codex-log.test.ts, tests/session-job.test.ts, tests/record-sessions.test.ts, tests/fixtures/record-cli.ts (optional)
