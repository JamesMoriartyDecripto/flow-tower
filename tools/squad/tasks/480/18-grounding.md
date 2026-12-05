# 480-18: grounding sees unprefixed paths, directories and missing drafts

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (new logic goes in its own detect-*.mjs file, not in inventory.mjs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): evaluation runs showed three holes in check-grounded.mjs: a code span with a repo path but no repo prefix (`config/runtime.exs`, `.github/workflows/ci.yml`) is skipped without a word, so dozens of paths in a report were never checked; a directory citation (`documenso/infra/`) fails as "file not found" even when the directory exists; a `(new)` file is accepted without checking that a draft of it exists. The report is checked, never changed.

Read examples/devops-studio/scripts/check-grounded.mjs and tests/devops-studio-grounded.test.ts.

1. A code span that is not a citation today (its first segment is not a repo name) but resolves as a file in exactly one of the repos at its commit: `missing` with reason "missing repo prefix: <repo>/<span>". It must contain a `/` or a `.` and no spaces; spans that match nothing stay ignored (they may be commands or generic names).
2. A citation ending in `/` resolves when that directory exists at the commit (`git ls-tree` or the working tree, as files do); no line numbers allowed on it ("bad line").
3. A new `--drafts <dir>` option (and a `drafts` argument to `checkGrounded`): when given, each `repo/path (new)` must exist as `<dir>/<repo>/<path>`, else `missing` with reason "no draft". Without the option nothing changes.

Tests (append), each report text holding the named code span in backticks:
- span `src/app.js:3`, where repo `api` has `src/app.js`: missing "missing repo prefix: api/src/app.js"; spans `npm test` and `README`: nothing.
- span `api/src/` resolves; span `api/nope/` does not.
- with `drafts` pointing at a temp dir holding `api/.github/workflows/ci.yml`: span `api/.github/workflows/ci.yml (new)` passes and span `api/deploy.sh (new)` is missing "no draft".

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-grounded.test.ts
