# 480-29: local Terraform state fails DOP20

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): step 27 turned a Terraform root with no backend block into a note, "no backend block: local state", but left the check passing ("IaC validated, locked and encrypted"). Local state has neither locking nor encryption, so the check must fail on it, with that note in place of "backend lacks locking or encryption".

Read examples/devops-studio/scripts/checks-rules.mjs (DOP20) and tests/devops-studio-checks.test.ts (the DOP20 cases step 27 added).

1. DOP20: a terraform root that is not monitoring-only and whose `backend` is null is a failure entry `{ path, note: 'no backend block: local state' }` (no line), alongside the other failure entries; a root with a backend keeps the existing rule. Remove the separate notes list for local state.

Tests: change the step-27 assertion on a root with `backend: null` so it also expects status `fail` (the note stays "no backend block: local state"); append a case where a root has providers, a lock file, an encrypted and locked backend and a validate step, which still passes.

Files: examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-checks.test.ts
