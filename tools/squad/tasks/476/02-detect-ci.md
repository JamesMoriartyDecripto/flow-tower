# 476-02: detect-ci.mjs: facts from GitHub and GitLab workflows

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/facts.d.mts (ci), detect-files.mjs (style).

Export `parseGithubWorkflow(relPath, text)` and `parseGitlabCi(relPath, text)`, each returning one `ci` entry, line-based (no YAML parser):
- triggers from `on:` (scalar, flow list, or map keys at the next indent); `pull_request_target` is its own trigger name;
- `uses: owner/repo@ref` (skip `./` and `docker://`), pinned when ref is 40 hex; permissions 'top' if a top-level `permissions:` exists, 'jobs' if every job has one, 'partial' if some, else 'none'; idToken when `id-token: write`;
- `environment:` values (scalar or `name:` under it); `run:` lines (single line, or each non-empty line of a `|` block, with its own line number); secrets from `secrets.NAME`; `services:` entries' `image:` values with line;
- GitLab: system 'gitlab', triggers ['merge_request_event'] when that string appears, `script:` items as runs, `environment:` names, `services:` images.
Tests (tests/devops-studio-ci.test.ts): `on: [pull_request]`, top-level `permissions: { contents: read }`, `actions/checkout@v4` and `actions/setup-node@`+40 hex, `environment: production`, `secrets.DEPLOY_KEY`, a `run: |` block with `npm ci` and `npm test` (two runs, right lines), a `services:` mongo image; map-style `on:` with push and pull_request; permissions on one of two jobs -> partial; `on: pull_request_target` -> triggers ['pull_request_target'].

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/detect-ci.d.mts, tests/devops-studio-ci.test.ts
