# 476-12: check-grounded reads the report format

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/check-grounded.mjs, its test tests/devops-studio-grounded.test.ts, and examples/devops-studio/report-template.md (the "Citations" paragraph and the entry format under "## Findings").

A real report showed three gaps. Fix each; append one test case per item to the existing test file (never rewrite it).
1. Entries: a finding entry starts at a line that begins with `**DOP` or `- **DOP` (a bold check id) and runs until the next such line or the next heading; its indented sub-bullets belong to it. Lines such as `- **Fix:**` are not entries. Only entries without a resolving path citation are `uncited`.
2. `repo/path (new)` (the code span followed by ` (new)`): a file the fix creates; it is not checked and is counted in a new `proposed` array, never in `missing`.
3. `repo/path:line@<hex commit>` and `repo/path@<hex commit>`: resolve with `git show <commit>:<path>` at that commit instead of the reviewed one (a secret only in the history). A commit that is not in the repo is missing with reason "unknown commit".
4. A code span with `{` or `*` in the path is missing with reason "one path per citation".
Update check-grounded.d.mts for `proposed`.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-grounded.test.ts
