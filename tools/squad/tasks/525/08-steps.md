# 525-08: the step chain writes its checks and commits to the record

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
Read tools/squad/trace.mjs, tools/squad/steps.sh, tools/squad/gate.mjs last ten lines (isMain), tools/squad/ledger.mjs (projectOf), tests/squad-scripts.test.ts (how steps.sh is run in a temp repo).
Verify: `run typecheck`, then `run test` on tests/squad-trace-steps.test.ts and tests/squad-scripts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests, bash-3-2

Why (#525): the checks and the commits happen outside a model run, and without them the record cannot say whether the work was good.

1. tools/squad/trace.mjs run as a script: `node trace.mjs add --repo <path> --issue <n> --kind check|commit --name <text> --status ok|error --started <ms> [--step <step>] [--output-file <path>] [--commit <sha>]`. It writes one event ending now, with the file's text (its last 40,000 characters) as output and { commit } as data when given. With tracing off it does nothing. It always exits 0 and prints nothing on stdout; wrong arguments get one usage line on stderr. Run directly is detected as gate.mjs does it (isMain).
2. tools/squad/steps.sh: export SQUAD_STEP with the step's name (the task file's name without .md) before the coder runs, and unset it after the last step. After the project's check, passed or failed, one 'check' event named 'project check' with the time it started, its status and its log as output file. After the commit succeeds, one 'commit' event named with the commit's subject and its sha. A failure of these two calls never changes the exit code or the output of the chain. Milliseconds come from node, since `date +%N` does not exist on macOS; do not start node for it more than once per step.
3. New tests/squad-trace-steps.test.ts: `add` with tracing on is read back with openStore; with tracing off it exits 0 and creates nothing; with a bad --kind it exits 0 with a usage line on stderr; one green step of steps.sh with a fake coder leaves a check with status ok and a commit whose data.commit is HEAD, both with the step's name; a red check leaves a check with status error and no commit.

Files: tools/squad/trace.mjs, tools/squad/steps.sh, tests/squad-trace-steps.test.ts+
