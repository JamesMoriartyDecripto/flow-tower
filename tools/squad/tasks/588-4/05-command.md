# 588-4 05: flow-tower record codex, pi and hermes

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests, never a real path, project or person.
Read src/cli/record.ts, src/cli/hermes-store.ts, src/core/session-job.ts, tests/record-cli.test.ts, bin/help-table.js (entry `record`), bin/commands.js and bin/options.js (how `--tower` reaches it), tests/cli-help.test.ts.
Reuse: `recordClaude` in src/cli/record.ts becomes the one path for all four; `readCodexLog`, `readPiLog`, `readHermes`, `sessionJob`, `projectOf`, `towerIn`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the readers exist, the command does not offer them.

Usage: `usage: flow-tower record claude-code|codex|pi <session.jsonl> --tower <tower> [--delivered <what> | --failed <why>] | record hermes <session id> --tower <tower> [--delivered <what> | --failed <why>] | record rows <file.json|->`

1. src/cli/record.ts: one table from the program to how its session is read, no chain of ifs. `codex` and `pi` take a file, the job is named by the file name without `.jsonl`, no subagents. `hermes` takes the id of a session, read from `state.db` in `HERMES_HOME`, or `~/.hermes` when it is unset or empty; the job is that id. No database, or an unknown id: `<path>: no Hermes database`, `<path>: no session <id>`, exit 1, nothing written. The project is found from the session's `cwd`; without one it is the folder of the file, and null for Hermes. `source` is the program's name. The printed lines stay as they are.
2. The output gains one line when a figure is missing in every run: `  not in the session: <cost | tokens | cost, tokens>`. It also applies to claude-code.
3. bin/help-table.js: the usage, one example for each new program, the params; then man/flow-tower.1 as `roffManual()` gives it (`npm run man`).
4. Append to tests/record-cli.test.ts: a session of each of the three is recorded with its source, node, tool calls and figures read back from the store; recorded twice, the same rows; `--failed` on a Pi session; an unknown Hermes id and a missing database write nothing; the `not in the session` line for Codex (cost) and its absence for a Pi session with both.

Files: src/cli/record.ts, bin/help-table.js, man/flow-tower.1, tests/record-cli.test.ts, bin/commands.js (optional), bin/options.js (optional), tests/cli-help.test.ts (optional)
