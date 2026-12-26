# 525-03: the switch, and a recorder that can never break a run

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append to it).
Read tools/squad/trace-store.mjs, tools/squad/ledger.mjs (ledgerPath), src/server/config.ts lines 32-75 and `effective`, tests/config.test.ts, config.example.json, src/cli/squad-local.ts lines 30-38.
Verify: `run typecheck`, then `run test` on tests/squad-trace.test.ts, tests/config.test.ts and tests/squad-init.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): recording is off unless the owner asks for it, and a problem with the record must never stop, fail or change a paid run.

1. New tools/squad/trace.mjs:
   - `tracePath(env)`: runs.db in the folder of `ledgerPath(env)`, so a test that sets SQUAD_LEDGER never writes in the user's database.
   - `tracingOn(env)`: true only when config.json in the user folder (FLOW_TOWER_HOME when set and not empty, else ~/.config/flow-tower) has `"tracing": true`. The file is JSONC: comments and trailing commas are accepted, and a `//` inside a string is not a comment. A missing or unreadable file, or any other value, is off.
   - `async openTrace(env, base, warn = console.error)`: `base` holds { project, issue, step }. Off: a recorder with `on: false` whose methods do nothing. On: `on: true` and the methods `startRun(run)`, `endRun(id, fields)`, `event(e)` and `close()`, which call the store with `base` merged in; `event` returns the event's id or undefined. If the store cannot open, warn once with `tracing off: <reason>` and return the off recorder. If a later call throws, warn once with `tracing stopped: <reason>` and do nothing from then on. No method ever throws or returns a promise, openTrace never rejects.
2. src/server/config.ts: ConfigSchema gets `tracing: z.boolean().optional()` described as 'Record what each dev squad run did in runs.db, on this machine only.'. Only the squad reads it: no change to `effective`. config.example.json: the key with a one-line comment, value false, in the style of its neighbours.
3. src/cli/squad-local.ts: add 'trace.mjs' to RUNNER_FILES.
4. New tests/squad-trace.test.ts, with a temp FLOW_TOWER_HOME: no config.json, `{"tracing": false}`, `{"tracing": "true"}` and broken JSON are off and no runs.db appears; `{ // note\n "url": "http://x//y", "tracing": true, }` is on; when on, an event written through the recorder is read back with openStore and carries project, issue and step of `base`; runs.db given as a folder warns once with 'tracing off' and returns `on: false`; after `close()`, two calls to `event` warn once with 'tracing stopped' and do not throw. Append to tests/config.test.ts one case: a config with tracing true is accepted, and "yes" is refused.

Files: tools/squad/trace.mjs+, src/server/config.ts, config.example.json, src/cli/squad-local.ts, tests/squad-trace.test.ts+, tests/config.test.ts
