# 476-14: proposed files in both citation forms

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-grounded.test.ts.

A real report wrote new files as `` `repo/path (new)` `` (the marker inside the code span) as well as `` `repo/path` (new) ``. Today the first form is silently skipped (a span with a space is not a citation), so a typo in a real path written that way would pass.
1. Accept both forms as proposed files: a span whose text ends with ` (new)`, or a span followed by ` (new)`. Both go to `proposed` (the path without the marker), never to `missing` and never silently dropped.
2. A proposed path must start with a known repo name; otherwise it is missing with reason "unknown repo".
3. A proposed path that already exists at the reviewed commit is missing with reason "exists, not new".
Append tests for each case (inside-span marker counted in proposed; unknown repo; existing file marked new).

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-grounded.test.ts
