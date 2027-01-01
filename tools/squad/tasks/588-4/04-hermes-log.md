# 588-4 04: read a Hermes session

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests, never a real path, project or person.
Read src/core/session-log.ts, src/core/pi-log.ts, tools/squad/trace-store.mjs lines 41-95 (how node:sqlite is loaded without its warning), src/cli/history.ts (how src/cli uses it), tests/pi-log.test.ts.
Reuse: `SessionLog`, `Subagent`; for node:sqlite the way src/server/history/db.ts loads it (read that file; if the loading is a function that is not exported, export it and import it): never a second loader.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Hermes keeps its sessions in one SQLite database, `~/.hermes/state.db`, not in files.

Tables (only the columns needed; times are seconds with decimals):
- `sessions`: `id`, `model`, `parent_session_id`, `title`, `cwd`, `started_at`, `ended_at`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `actual_cost_usd`. `input_tokens` does not include the cached ones. The figures are totals of the whole session. `estimated_cost_usd` is an estimate: never read.
- `messages`: `id`, `session_id`, `role` (`user`, `assistant`, `tool`), `content`, `tool_call_id`, `tool_calls` (JSON text: `[{ "id", "function": { "name", "arguments": JSON text } }]`), `tool_name`, `timestamp`, `finish_reason` (`tool_calls`, `stop`, null), `display_kind` (null, `hidden`, `steer`, `async_delegation_complete`), `_compressed_summary`. Messages dropped from the context by a compaction keep their row: read them too, in order of `id`.

1. New file src/core/hermes-log.ts, pure, no database: `interface HermesSession`, `interface HermesMessage` with those columns, and `readHermesSession(session, messages): SessionLog`.
   - Rows with `display_kind` `hidden` or `_compressed_summary` 1 are skipped. A `user` row opens a turn; `origin` is `'human'` when `display_kind` is null or `steer`, else the `display_kind`. A `steer` joins the open turn's prompt instead of opening one.
   - A request for each `assistant` row: id the row's id as text, the session's model, `ended` its time, `started` the time of the row before it in the turn, `text` its content when not empty, no tokens, no cost; `stopReason` `tool_use` for `tool_calls`, else the value.
   - A tool for each entry of `tool_calls`, closed by the `tool` row with its `tool_call_id`. `input` the parsed arguments, or the text when it is not JSON. `failed` when the content is a JSON object with a numeric `exit_code` other than 0, or with a non-empty text `error`.
   - `finished` and `report` when the last request has `finish_reason` `stop`.
   - `totals` only when the session has exactly one turn: prompt = input + cache read + cache write, cached = cache read, output, cost = `actual_cost_usd` when it is a number above 0. With more turns they cannot be divided, so nothing.
   - Times become whole milliseconds.
2. New file src/cli/hermes-store.ts: `readHermes(path: string, id: string): Promise<{ log: SessionLog; subagents: Subagent[] } | undefined>`. Opens the database **read only**, always closes it, undefined when the session is not there. Subagents: the sessions whose `parent_session_id` is this one, and theirs in turn, each once; `type` `'subagent'`, `description` its title.
3. src/core/session-job.ts: `write_file` and `patch` join `EDIT_TOOLS`.
4. New file tests/hermes-log.test.ts: the pure reader with exact `toEqual` (one turn with totals; two turns without; a steer; a hidden row; a command with exit code 1; broken arguments), and `readHermes` on a small database made by the test in its temporary folder (a session with a child and a grandchild; an unknown id; the file is the same bytes after the read).

Files: src/server/history/db.ts (optional), src/core/hermes-log.ts+, src/cli/hermes-store.ts+, src/core/session-job.ts, tests/hermes-log.test.ts+
