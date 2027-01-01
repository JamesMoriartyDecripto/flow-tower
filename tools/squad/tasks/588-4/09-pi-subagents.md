# 588-4 09: the subagents of Pi, and a job named by its session

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; invented names and texts in the tests.
Read src/core/session-log.ts, src/core/pi-log.ts, src/core/codex-log.ts, src/core/session-job.ts (`Subagent`, `parentRun`), src/cli/record.ts (`fromFile`, `subagentsOf`, `PROGRAMS`), tests/fixtures/record-cli.ts, tests/record-sessions.test.ts, tests/pi-log.test.ts.
Reuse: `Subagent.parent`, made for Hermes, ties a subagent to the turn of its parent; `readText` and `timeOf`. Put the search for Pi's subagents in the new file, not in record.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): on real sessions, Pi keeps each subagent in a file below the folder named after its parent's file, often called `session.jsonl`. They were not read. And as the job took its name from the file, two different sessions both called `session.jsonl` were one job: recording the second deleted the first.

What Pi writes:
- a session `<folder>/<name>.jsonl` has its subagents anywhere below `<folder>/<name>/`, such as `<folder>/<name>/<run id>/run-0/session.jsonl` or `<folder>/<name>/forks/<id>/<name of the child>.jsonl`; these can have subagents of their own;
- the first line of a subagent is `{ "type": "session", "id", "timestamp", "cwd", "parentSession": "<path of the parent's file>" }`; the first line of any session has its `id`, unique;
- `{ "type": "session_info", "name": "…" }`, in some sessions, is the name of the session;
- a fork starts with a copy of the parent's lines, with the same `id` on each line.

1. src/core/session-log.ts: `SessionLog` gains `id?: string`. `readPiLog` takes it from the `session` line, `readCodexLog` from `payload.id` of `session_meta`. `readPiLog` also gives `title` from the last `session_info` with a name, and takes a second parameter `known: ReadonlySet<string> = new Set()`: a `message` line whose `id` is in it is skipped.
2. New file src/cli/pi-subagents.ts, `piSubagents(file: string, readText: (path: string) => string): Subagent[]`: every `.jsonl` below the folder named after the file, in a stable order, whose first line is a session with a `parentSession`. `id` the session's id; `type` `'subagent'`; `description` its title; `log` from `readPiLog` without the lines of the file named by its `parentSession` when that file was read too; `parent` `{ id: 'main' when the parent is the file asked for, else the parent session's id, at: the time of its first line }`, undefined when its parent is none of the files read. Compare the parent by its path, resolved; when it is not the same path, by file name and folder name together, since a folder of sessions can have been moved. A file that is not a session is left out.
3. src/cli/record.ts: the job is named `log.id`, else the file name as today. Claude Code keeps the file name. `pi` uses `piSubagents`. The printed line uses the title, else the job's name.
4. Tests. tests/pi-log.test.ts and tests/codex-log.test.ts: the id, the title, the known lines skipped; existing exact expectations gain the `id` only where their input has one. tests/record-sessions.test.ts: a Pi session with a subagent and a subagent of it, one of them a fork that copies the parent's prompt: three agents, each run with the right parent and the copied prompt counted once; two sessions in two folders both called `session.jsonl`, with different ids, are two jobs in the store; a Codex session recorded twice is one job.

Files: src/core/session-log.ts, src/core/pi-log.ts, src/core/codex-log.ts, src/cli/pi-subagents.ts+, src/cli/record.ts, tests/pi-log.test.ts, tests/codex-log.test.ts, tests/record-sessions.test.ts, tests/fixtures/record-cli.ts (optional)
