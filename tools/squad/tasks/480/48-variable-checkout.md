# 480-48: any git checkout or fetch of a variable ref under a privileged trigger

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): under `pull_request_target` or `workflow_run`, detect-ci.mjs `untrustedCheckout` flags `git checkout`/`git fetch` only when the line names a known head spelling. `git fetch origin pull/$PR/head`, `git checkout FETCH_HEAD`, `git checkout $HEAD_REF` and `git checkout $PR_SHA` all check out a fork's code with the repository's secrets and are missed. Chasing spellings does not end: a checkout whose ref comes from a variable is the risk.

Read examples/devops-studio/scripts/detect-ci.mjs (`untrustedCheckout`) and tests/devops-studio-ci.test.ts.

1. A line containing `git checkout` or `git fetch` is an untrusted checkout when it also matches the existing HEAD pattern, or holds `$` (a shell variable or `${{ }}`), `pull/`, or `FETCH_HEAD`. `gh pr checkout` and the `actions/checkout` branch are unchanged. Under other triggers nothing changes.

Tests (append): under `on: pull_request_target`, a `run: |` block with `git fetch origin pull/$PR/head` gives a non-null `untrustedCheckout`; so does `git checkout $PR_SHA`; `git checkout main` does not.

Files: examples/devops-studio/scripts/detect-ci.mjs, tests/devops-studio-ci.test.ts
