# 464-04: role models come from the main checkout's squad.json

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: run test on tests/squad-runner-deps.test.ts.
Read tools/squad/runner-deps.mjs (role, steps, reviewPass, quality), tools/squad/config.mjs (modelFor), tests/squad-runner-deps.test.ts (describe('quality')).

Why: run.mjs reads squad.json from --repo, the worktree, whose copy is the coder's to edit; setup and the security fallback already come from the main checkout. A coder could pick its own reviewer.

1. In tools/squad/runner-deps.mjs: role() always passes `--model` with modelFor(loadConfig(repo), name); reviewPass passes `--model` with `model ?? modelFor(loadConfig(repo), name)`; steps() adds `CODER_MODEL: env.CODER_MODEL || modelFor(loadConfig(repo), 'coder')` to the env it already passes. A model that is undefined is not passed (keep the run.mjs default). One comment: the worktree's squad.json is the coder's to edit.
Append to tests/squad-runner-deps.test.ts: with the main checkout's squad.json naming models { reviewer: 'rev/model', coder: 'cod/model', triage: 'tri/model' } and the worktree's naming 'evil/model' for each, role('triage', ...) passes --model tri/model, the reviewer pass passes --model rev/model, and steps() passes env.CODER_MODEL 'cod/model'.
Files: tools/squad/runner-deps.mjs, tests/squad-runner-deps.test.ts
