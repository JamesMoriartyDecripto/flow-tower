# 476-22: directory citations with a trailing slash

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/checks.d.mts and tests/devops-studio-grounded.test.ts.

1. The symlink check runs `git ls-tree <commit> -- <path>` with the path as cited; for a directory cited with a trailing slash (`repo/backup/`) git lists its children, and a child that is a symlink wrongly rejects the directory. Strip trailing slashes before ls-tree and read the mode only of the entry whose name equals the path itself; a tree (040000) is a directory, 120000 a symlink.
2. checks.d.mts: declare the `scanners` key that score() returns in the summary.
Append a test: a committed directory `backup/` that contains a symlink, cited as `repo/backup/` without a line -> resolves.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/checks.d.mts, tests/devops-studio-grounded.test.ts
