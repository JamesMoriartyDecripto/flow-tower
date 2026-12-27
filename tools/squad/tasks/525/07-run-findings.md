# 525-07: the objections of a review are recorded one by one

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
tools/squad/run.mjs is over 400 lines already and is meant to grow by this step: that is accepted, do not split it.
Read tools/squad/gate.mjs lines 1-45 (parseVerdict), tools/squad/run.mjs (every use of hasVerdict and of record('finish'), tests/squad-trace-run.test.ts.
Verify: `run typecheck`, then `run test` on tests/squad-trace-run.test.ts and tests/squad-verdict.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an objection needs a name of its own, so that its outcome can be recorded later.

1. run.mjs: when a run of a role that needs a verdict is about to call `record('finish', …)` (the oneshot exit and the loop's finish), each finding of parseVerdict is first written as one event of kind 'finding': id `${runId}.${n}` with n from 1 in the verdict's order, name the finding's `file`, data the finding as parsed, started = ended = now. One small function serves both exits.
2. Append to tests/squad-trace-run.test.ts: a reviewer verdict with two findings leaves findings .1 and .2 with their file and text, in both modes (oneshot and --loop); a verdict with none leaves no finding event.

Files: tools/squad/run.mjs, tests/squad-trace-run.test.ts
