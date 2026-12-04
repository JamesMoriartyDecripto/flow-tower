# 476-07: check-grounded.mjs verifies every citation in the report

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies. Under 400 lines. Size: write each file with write_file in parts of at most 80 lines: the first part with write_file, each next part appended with edit_file (old = the file's last line). A longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests, so test callbacks need typed parameters, never implicit any. Verify: run test on tests/devops-studio-grounded.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read examples/devops-studio/report-template.md, examples/devops-studio/prompts/synthesizer.md, examples/devops-studio/scripts/inventory.d.mts, examples/tower-optimizer/scripts/check-quotes.mjs (same idea for towers).

Why (#476): a model never checks its own citations; a finding that cites a file or line that does not exist is dropped before a person reads it.

CLI: `node examples/devops-studio/scripts/check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--json]`. Exit 0 when grounded, 1 when anything is missing; prints a readable list (or JSON with --json).
1. Citations are inline code spans `` `repo/path:line` `` or `` `repo/path` `` (repo = a facts.repos name, line optional, `:a-b` ranges allowed) and check ids `DOPnn`. Ignore code spans whose first segment is not a repo name.
2. A path citation resolves when the file exists under that repo's root (resolve, then reject anything outside the root, including through `..` or symlinks: use realpathSync and a prefix check) and, with a line, the file has at least that many lines (the end of a range). When facts has the repo's commit and the repo is a git repo, read the file at that commit with `git show <commit>:<path>` (execFileSync, args array) so later edits do not change the result.
3. A check id resolves when it exists in the scorecard (when given) or matches DOP01-DOP32.
4. Findings: under `## Findings`, every `### ` or `- **` entry until the next `## ` must contain at least one resolving path citation; entries with none are listed as `uncited`.
5. `checkGrounded(reportText, facts, scorecard?)` returns { ok, citations: number, missing: { cite, reason }[], uncited: string[] } and is exported; `check-grounded.d.mts` types it.

Tests (tests/devops-studio-grounded.test.ts): a temp git repo `api` with src/a.js of 3 lines committed; facts with that repo and commit. A report with `api/src/a.js:2` (ok), `api/src/a.js:9` (missing: line), `api/src/none.js` (missing: file), `api/../../etc/passwd` (missing: outside), a finding without citations (uncited), `DOP99` (missing: unknown check), and a code span `npm ci` (ignored). Editing src/a.js after the commit to 20 lines must not make `api/src/a.js:9` resolve. CLI exit codes 0 and 1.
Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-grounded.test.ts
