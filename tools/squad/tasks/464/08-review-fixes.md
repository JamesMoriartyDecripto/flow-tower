# 464-08: cap the stage output; the pack names unknown severity

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-runner-cli.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read tools/squad/runner.mjs (realExec maxBuffer, stageExec), tools/squad/pack.mjs (line 70), tools/squad/gate.mjs (blocks, line 91).

Why (security pass on #464): spawnSync had maxBuffer 64 MB, stageExec keeps all output, so a stage can grow the runner's memory without bound. The pack says only critical and high unverified findings block, while the gate also blocks an unknown severity.

1. In stageExec keep at most the last 64 MB of each stream (one const STAGE_MAX shared with realExec's maxBuffer): when the text grows past it, drop from the start. The end is what callers read (the report, the last lines of a red step). One comment.
2. In tools/squad/pack.mjs line 70 replace "an unverified critical or high finding still blocks the merge" with "an unverified critical, high or unknown-severity finding still blocks the merge".
Append to tests/squad-runner-cli.test.ts (timeout 20000): stageExec('node', ['-e', 'process.stdout.write("x".repeat(70 * 1024 * 1024) + "END")']) resolves with stdout of length at most 64 MB that ends with "END".
Files: tools/squad/runner.mjs, tools/squad/pack.mjs, tests/squad-runner-cli.test.ts
