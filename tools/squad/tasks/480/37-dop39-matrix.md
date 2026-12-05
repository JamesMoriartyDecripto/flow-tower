# 480-37: DOP39 compares the engines floor with the oldest version tested

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): DOP39 fails when the `engines` floor is older than the Node that CI or `.nvmrc` tests. It compares the floor with every stated version, so a CI matrix `[18, 20, 22]` with `engines: '>=18'` fails twice, though the floor equals the oldest version tested, which is exactly right.

Read examples/devops-studio/scripts/checks-rules-runtime.mjs (DOP39) and tests/devops-studio-checks.test.ts ("DOP39 fails on engines below CI").

1. Compare the floor's major with the lowest major among the stated versions (`.nvmrc` and CI). One finding at most: when the floor is below that lowest major, note `engines ${r.engines} allows Node ${floor} while the oldest version tested is ${lowest}: raise the floor`. Keep the comment above it.
2. Nothing else changes; the existing assertions (a note containing '22' for `>=18` against CI `['22']`, `>=22` open) keep passing.

Tests (append):
- `engines: '>=18'`, CI versions `['18', '20', '22']`: no engines finding (status not `fail` on that ground; with nothing else stated the status is `open`).
- `engines: '>=16'`, CI versions `['18', '20']`: exactly one finding, whose note contains "oldest version tested is 18".

Files: examples/devops-studio/scripts/checks-rules-runtime.mjs, tests/devops-studio-checks.test.ts
