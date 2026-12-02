# 464-05: squad doctor finds the key where run.mjs does

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: run test on tests/squad-local.test.ts.
Read src/cli/squad-local.ts (credentialSource lines 66-77, doctor lines 185-225), tools/squad/run.mjs (key files, lines 113-124), tests/squad-local.test.ts (lines 95-100, 345-355).

Why: run.mjs loads the key from the environment, the user key file, then the checkout's git-ignored key file and the main checkout's. doctor checks only the first two, so it reports FAIL on a key the run finds.

1. credentialSource(env, keyFiles: string | string[]): the environment first, then each file in order, the first that holds the key wins (a string is one file, so the existing calls keep working).
2. doctor passes [keyFile, join(root, DOT), join(main, DOT)] where main is the parent of `git rev-parse --git-common-dir` run in root through the doctor's exec and resolved against root; when that git call fails, only the first two. Duplicates are removed.
Append to tests/squad-local.test.ts: a key only in a checkout's key file is found and the detail names that file; a missing user key file with no other file is still undefined.
Files: src/cli/squad-local.ts, tests/squad-local.test.ts
