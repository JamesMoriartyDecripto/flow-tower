# 525-10: one command records what became of an objection

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
Read tools/squad/trace.mjs, tools/squad/trace-store.mjs, tools/squad/cost.mjs (a small command of this folder), src/cli/squad-local.ts lines 30-38.
Verify: `run typecheck`, then `run test` on tests/squad-decide.test.ts and tests/squad-init.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): reviewers raise objections and nobody can say later which were fixed. The lead records the outcome with one command. Nothing recorded means unknown, never fixed.

1. New tools/squad/decide.mjs, a command:
   - `node tools/squad/decide.mjs --issue <n> [--repo <path>]` prints one line per finding of that project and issue that has no outcome: id, severity, file and the first 120 characters of what it says, control characters replaced by a space; then `<k> of <n> objections have no outcome`. With no findings: `no objections recorded for #<n>`.
   - `node tools/squad/decide.mjs --finding <id> --outcome fixed|dropped|postponed --reason "<text>" [--commit <rev>] [--issue <n>] [--repo <path>]` writes one event of kind 'decision': name is the finding's id, status the outcome, data { reason, commit }. fixed needs --commit, which is resolved to a full sha in the repo and refused when git does not know it; --reason must not be blank; the finding must exist. A later decision on the same finding replaces the earlier one when read; both stay stored. It prints `<id>: <outcome>`.
   - Exit 0 when done, 2 for wrong usage (one line that names the problem), 1 when tracing is off or the record cannot be opened (one line that says how to turn it on: `"tracing": true` in config.json of the user folder).
   - Without --issue it is taken from the branch, as run.mjs does (issueOf).
2. Export from decide.mjs a pure `openObjections(events)`: the findings with no decision, from the events of one issue. The command uses it.
3. src/cli/squad-local.ts: add 'decide.mjs' to RUNNER_FILES.
4. New tests/squad-decide.test.ts, spawning the command on a temp repo with a store filled through openStore: two findings are listed; after one is fixed with --commit HEAD only the other is listed and the stored commit is the full sha; fixed without --commit, a blank reason, an unknown outcome and an unknown finding exit 2 and write nothing; tracing off exits 1; a finding whose text holds a newline and an escape character prints on one line.

Files: tools/squad/decide.mjs+, src/cli/squad-local.ts, tests/squad-decide.test.ts+
