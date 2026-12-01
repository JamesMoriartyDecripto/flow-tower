# 464-09: realExec kills a timed-out child with SIGKILL

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-runner-cli.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read tools/squad/runner.mjs (realExec).

Why (security pass on #464): realExec's timeout (setup, 15 min; the signal report's gh calls) sends SIGTERM, and spawnSync then waits for a child that ignores it: measured, a 2 s timeout returned after 8 s.

1. Add `killSignal: 'SIGKILL'` to realExec's spawnSync options and extend the comment above it in one sentence.
Files: tools/squad/runner.mjs
