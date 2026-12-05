# 476-08: check-grounded.mjs: verify every citation in the report

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/report-template.md, examples/devops-studio/prompts/synthesizer.md, examples/devops-studio/scripts/facts.d.mts, examples/tower-optimizer/scripts/check-quotes.mjs (same idea for towers).

CLI: `node examples/devops-studio/scripts/check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--json]`. Exit 0 when grounded, 1 when anything is missing.
1. Citations: inline code spans `` `repo/path:line` ``, `` `repo/path:a-b` ``, `` `repo/path:a,b` `` or `` `repo/path` `` where repo is a facts.repos name; check ids `DOPnn`. Ignore other code spans.
2. A path resolves when the file exists at the repo's commit (`git show <commit>:<path>` through execFileSync, args array) or, without a commit, on disk under the root (realpathSync and a prefix check: nothing outside the root, through `..` or symlinks); with lines, the file has at least the highest line cited.
3. A check id resolves when it is in the scorecard (when given) or within DOP01-DOP42.
4. Under `## Findings`, every `- **` entry until the next one must contain at least one resolving path citation in itself or its sub-bullets; the others are `uncited`.
5. Export `checkGrounded(reportText, facts, scorecard?)` -> { ok, citations, missing: { cite, reason }[], uncited: string[] }; declare it in check-grounded.d.mts.
Tests (tests/devops-studio-grounded.test.ts): a temp git repo `api` with src/a.js of 3 lines committed; `api/src/a.js:2` ok, `api/src/a.js:9` missing line, `api/src/none.js` missing file, `api/../../etc/passwd` missing outside, a finding without citations uncited, `DOP99` unknown check, `npm ci` ignored; editing src/a.js to 20 lines after the commit must not make `:9` resolve; CLI exit codes 0 and 1.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-grounded.test.ts
