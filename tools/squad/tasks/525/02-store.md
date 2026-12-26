# 525-02: the database of squad runs

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append to it).
Read tools/squad/redact.mjs, src/server/history/db.ts (importSqlite and openHistory: the pattern to follow, not to import), src/server/history/schema.ts (user_version), src/cli/squad-local.ts lines 30-38.
Verify: `run typecheck`, then `run test` on tests/squad-trace-store.test.ts and tests/squad-init.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): a local, optional record of what each squad job did. It holds prompts and tool results, so it is private, redacted and expires.

1. New tools/squad/trace-store.mjs: `export async function openStore(path, now = Date.now())`. It imports node:sqlite dynamically (a Node without it must reject here, not when the module loads) and hides only the ExperimentalWarning about SQLite during that import, restoring process.emitWarning after. It creates a missing parent folder with mode 0700, creates a missing database file empty with mode 0600 before SQLite opens it (a file that exists is chmodded to 0600), sets journal_mode WAL, synchronous NORMAL, busy_timeout 250, secure_delete ON, creates the schema, prunes, and returns the store. PRAGMA user_version is 1; a file with a higher version is refused with an Error that says so.
2. Schema, three tables:
   - texts(hash TEXT PRIMARY KEY, body TEXT NOT NULL, seen INTEGER NOT NULL)
   - runs(id TEXT PRIMARY KEY, project, issue, step, role, model, node, commit_sha TEXT, started INTEGER NOT NULL, ended INTEGER, outcome TEXT, mode TEXT, cost REAL, prompt_tokens, cached_tokens, output_tokens INTEGER)
   - events(id TEXT PRIMARY KEY, run_id TEXT, project, issue, step, kind TEXT NOT NULL, name TEXT, started INTEGER NOT NULL, ended INTEGER NOT NULL, status TEXT, data TEXT, input TEXT, output TEXT); input and output hold a hash of texts, or null.
   Indexes: runs(project, issue, started), events(project, issue, started), events(started), texts(seen).
3. The store's methods, all synchronous, with camelCase fields:
   - `startRun({ id, project, issue, step, role, model, node, commit, started })`
   - `endRun(id, { ended, outcome, mode, cost, promptTokens, cachedTokens, outputTokens })`; cost null means unknown.
   - `addEvent({ id, runId, project, issue, step, kind, name, started, ended, status, data, input, output })` returns the event's id (randomUUID when none is given). `data` is an object stored as JSON. `input` and `output` are texts: each is stored in texts under the sha256 of its redacted body, once, and `seen` moves to the event's `ended`. The event and its texts are written in one transaction.
   - `run(id)` returns the run or undefined; `events({ project, issue })` returns them ordered by started, then by the order they were written, with `data` parsed and `input` and `output` as texts (null when expired).
   - `close()`.
   Every string of a run or an event, `data` included, goes through redact or redactAll before it is hashed or written: this is the only place that does it.
4. Pruning at open: texts whose `seen` is more than 14 days before `now` are deleted; runs and events whose `started` is more than 395 days before `now` are deleted. Export the two numbers as `KEEP = { textDays: 14, rowDays: 395 }`.
5. src/cli/squad-local.ts: add 'trace-store.mjs' to RUNNER_FILES.
6. New tests/squad-trace-store.test.ts, each case in its own temp folder: a run and its events read back in order with their texts; the same input on two events is one row of texts (open the file with node:sqlite to count); a key in input, in name and in data is '[redacted]' in the raw file bytes of the database and its -wal; the file mode is 0600, also for -wal and -shm (skip the mode check on win32); at 14 days a text is kept and at 15 it reads null while its event stays; at 396 days run and event are gone; two stores open on one file both write; a file with user_version 99 is refused.

Files: +tools/squad/trace-store.mjs, src/cli/squad-local.ts, +tests/squad-trace-store.test.ts
