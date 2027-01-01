# 588-4 02: read a Codex session

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests, never a real path, project or person.
Read src/core/session-log.ts, src/core/claude-log.ts (how lines are parsed and skipped), src/core/trace-run.ts (`isObject`, `str`), tests/claude-log.test.ts.
Reuse: `SessionLog` and its parts; `isObject`, `str`; `parseLines` and `timeOf` of claude-log.ts: move them to session-log.ts, exported, and import them in both readers.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Codex keeps each session in a JSON lines file (`~/.codex/sessions/<year>/<month>/<day>/rollout-….jsonl`, seen with Codex 0.180).

The lines, each `{ "timestamp": ISO text, "type": …, "payload": { … } }`:
- `session_meta`: `payload.cwd`.
- `turn_context`: `payload.turn_id`, `payload.model`.
- `event_msg` with `payload.type`:
  - `task_started`: `turn_id`; opens a turn;
  - `item_completed`: `turn_id`, `started_at_ms`, `completed_at_ms` (whole milliseconds), `item` with `type` and `id`:
    `UserMessage` (`content: [{ type: "text", text }]`), `AgentMessage` (`content: [{ type: "Text", text }]`), `CommandExecution` (`command: [text]`, `status`, `exit_code`, `aggregated_output`), `FileChange` (`changes: { "<path>": { type } }`, `status`, `stdout`, `stderr`), `Extension` (`kind: "web.search"`, `query`), `ImageView` (`path`), `Reasoning`;
  - `task_complete`: `turn_id`, `last_agent_message`; `turn_aborted`: `turn_id`, `reason`.
- `token_usage_record`: `payload.turn_id`, `response_id`, `model`, `usage: { input_tokens, cached_input_tokens, output_tokens }`; written once for each model response, when it ends. `input_tokens` already includes the cached ones.
- Everything else, `response_item` lines included, is skipped: they repeat the items, and hold texts Codex adds by itself.

1. New file src/core/codex-log.ts, `readCodexLog(text: string): SessionLog`.
   - A turn for each `turn_id`: `started` the time of `task_started`, `ended` the latest time of its lines, `origin: 'human'`, `prompt` the texts of its `UserMessage` items joined by a blank line. A turn without a user message is kept with an empty prompt and `origin: 'codex'`.
   - A request for each `token_usage_record`: `id` the response id, `ended` the time of the line, `started` the end of the latest tool or request before it in the turn, else the start of the turn; `promptTokens` = `input_tokens`, `cachedTokens`, `outputTokens`, each undefined when it is not a number; `text` the `AgentMessage` texts since the request before it; no cost.
   - A tool for each completed `CommandExecution` (name `shell`, input `{ command: <the texts joined by a space> }`), `FileChange` (name `apply_patch`, input `{ path: <first path>, files: [all the paths] }`), `Extension` (name its `kind`, input `{ query }`), `ImageView` (name `view_image`, input `{ path }`). `done: true`; `failed` when `status` is `failed` or `exit_code` is a number other than 0; `output` the aggregated output, or stdout and stderr of a change.
   - `task_complete`: `finished: true`, `report` the last message. `turn_aborted`: `finished: false`, `stopped: true`.
   - Lines that are not JSON, of another type or without a known turn are skipped.
2. src/core/session-job.ts: `apply_patch` joins `EDIT_TOOLS`.
3. New file tests/codex-log.test.ts: one whole session with two turns (a command that works, one with exit code 1, a file change, a web search, two responses, `task_complete`; then an aborted turn), with exact `toEqual` on the first turn; an unknown line and a broken one are skipped; `response_item` lines add nothing; a usage without numbers leaves the tokens undefined.

Files: src/core/codex-log.ts+, src/core/session-log.ts, src/core/claude-log.ts, src/core/session-job.ts, tests/codex-log.test.ts+
