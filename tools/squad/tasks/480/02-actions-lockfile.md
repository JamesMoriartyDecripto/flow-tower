# 480-02: DOP03 accepts the GitHub Actions lockfile

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/checklist.md (DOP03 in both tables), examples/devops-studio/scripts/detect-ci.mjs (uses), detect-files.mjs, inventory.mjs (how a repo's facts are built), checks-rules.mjs (DOP03, zizmorBad), facts.d.mts and tests/devops-studio-ci.test.ts, tests/devops-studio-checks.test.ts.

GitHub now offers a workflow dependency lockfile, `.github/workflows/actions.lock`: for a repo that has it, pinning step actions to a SHA is no longer needed, but calls to reusable workflows (a `uses:` whose action path contains `/.github/workflows/`) are not covered and still need a 40-character SHA.
1. Facts: each repo gets `ci_lockfile: boolean`, true when `.github/workflows/actions.lock` exists in the repo (a regular file, not a symlink).
2. detect-ci.mjs uses(): each entry also gets `reusable: boolean` (the action path contains `/.github/workflows/`).
3. checks-rules.mjs DOP03: with `ci_lockfile`, only reusable entries that are not pinned fail, and zizmor `unpinned-uses` findings are ignored; the pass note says the lockfile covers the step actions. Without it, the rule is unchanged.
4. facts.d.mts and detect-ci.d.mts declare the new fields.
Tests (append): a workflow with `actions/checkout@v4` and a lockfile passes DOP03; the same with a reusable workflow `org/repo/.github/workflows/build.yml@main` and a lockfile fails on that line; without a lockfile `actions/checkout@v4` fails as before; a symlinked actions.lock does not count.

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/detect-ci.d.mts, examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/facts.d.mts, examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-ci.test.ts, tests/devops-studio-checks.test.ts
