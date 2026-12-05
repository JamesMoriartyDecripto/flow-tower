# 480-05: DOP06 is unavailable for a one-person team

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/checklist.md (DOP06 in both tables and the "unavailable" status), examples/devops-studio/scripts/checks-rules.mjs (DOP06), checks.mjs (how ctx reaches a rule), inventory.mjs parseContext (context.profile) and tests/devops-studio-checks.test.ts.

A one-person team cannot have a review by someone other than the author, so DOP06 would be a permanent blocker.
1. checks-rules.mjs DOP06: after the plan test, when `ctx.profile?.org` is `solo` (case-insensitive, trimmed), return `unavailable` with the note "one-person team: required checks plus a recorded self-review compensate". The rest is unchanged.
Tests (append): with profile org solo and protection unknown, DOP06 is unavailable with that note; with org startup it stays open; with no profile it stays open.

Files: examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-checks.test.ts
