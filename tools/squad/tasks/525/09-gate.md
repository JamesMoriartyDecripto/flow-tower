# 525-09: the gate writes its answer to the record

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
Read tools/squad/trace.mjs, tools/squad/gate.mjs from `// ---- command line` to the end, tools/squad/ledger.mjs (issueOf, projectOf), tests/squad-gate.test.ts (how the command is run with a fake gh).
Verify: `run typecheck`, then `run test` on tests/squad-gate.test.ts and tests/squad-prs.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the gate's answer happens outside a model run, and it says whether the reviewed commit was good enough to merge.

1. tools/squad/gate.mjs: before `main` returns its exit code, one event of kind 'gate' through openTrace: name `PR #<n>`, status 'ok' when READY, else 'error', data { commit: head, reasons }, output the printed text, started when main began. The issue comes from issueOf(undefined, <current branch of the repo>). `main` becomes async and its caller awaits it; output and exit codes stay the same, a rejected main still prints its message and exits 1.
2. Append to tests/squad-gate.test.ts, with tracing on in a temp FLOW_TOWER_HOME: a NOT READY answer leaves one gate event with its reasons and the head commit, and the exit code is 1; with tracing off no runs.db appears.

Files: tools/squad/gate.mjs, tests/squad-gate.test.ts
