# 476-21: a cited symlink is not a file

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/check-grounded.mjs and tests/devops-studio-grounded.test.ts.

A cited path that is a symlink in git (mode 120000) resolves today as a file whose text is the link target, so its line count is wrong. Before reading a citation at a commit, read its mode with `git ls-tree <commit> -- <path>` through the existing `git` helper; mode 120000 is missing with reason "symlink". Append a test: a committed symlink cited with a line -> missing "symlink".

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-grounded.test.ts
