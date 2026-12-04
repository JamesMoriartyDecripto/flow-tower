# 476-02: detect-ci.mjs: facts from GitHub and GitLab workflows

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies: node:fs, node:path, node:child_process only. Comments explain why.
Size: each file you write stays under 150 lines. Write a file with write_file in parts of at most 80 lines: the first part with write_file, each next part appended with edit_file (old = the file's last line). A longer single call gets cut and is lost.
Verify: run test on tests/devops-studio-inventory.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio's facts come from code, never from a model. The scripts only READ the target repos: never install, build or run anything from them.

Read examples/devops-studio/scripts/inventory.d.mts (the `ci` field), examples/devops-studio/scripts/detect-files.mjs (style).

Export `parseGithubWorkflow(relPath, text)` and `parseGitlabCi(relPath, text)` returning one `ci` entry, and `mongoServiceIn(text)` (true when a `services:` entry's image starts with `mongo`). Detection rule 4, line-based, no YAML parser:
4. GitHub workflows `.github/workflows/*.yml|yaml`, line-based (no YAML parser): triggers from `on:` (scalar, list or map keys at the next indent); `uses: owner/repo@ref` lines (skip `./` local actions and `docker://`), pinned when ref is 40 hex chars; permissions 'top' if a top-level `permissions:` exists, 'jobs' if every job has one, 'partial' if some, 'none'; idToken when `id-token: write` appears; `environment:` values (scalar or `name:` under it); `run:` lines (single line, or the first line of a `|` block); secrets from `secrets.NAME`. GitLab `.gitlab-ci.yml`: system 'gitlab', triggers ['merge_request_event'] when that string appears, `script:` lines as runs, `environment:` names.

Append to tests/devops-studio-inventory.test.ts (each `it` with { timeout: 20000 }): a workflow with `on: [pull_request]`, top-level `permissions: { contents: read }`, `uses: actions/checkout@v4` and `uses: actions/setup-node@` + 40 hex, `environment: production`, `secrets.DEPLOY_KEY`, a `run: npm test` line and a mongo service -> triggers ['pull_request'], pinned false then true with their lines, permissions 'top', environments production, secrets ['DEPLOY_KEY'], runs include npm test, mongoServiceIn true. A map-style `on:` with `push:` and `pull_request:` keys -> both triggers. A workflow with permissions on one of two jobs -> 'partial'.
Files: examples/devops-studio/scripts/detect-ci.mjs, tests/devops-studio-inventory.test.ts, examples/devops-studio/scripts/detect-ci.d.mts
