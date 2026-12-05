# 480-35: DOP39 says what an old engines floor allows

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): DOP39 fails when the `engines` floor is below the Node version that `.nvmrc` or CI states, because `>=18` then lets a host run an 18 that CI never tests (checklist.md, DOP39 facts row). The note reads "engines >=18 is below 20", which a reviewer took for a bug (a `>=18` floor is satisfied by 20). The note must say why it is a problem.

Read examples/devops-studio/scripts/checks-rules-runtime.mjs (DOP39) and tests/devops-studio-checks.test.ts ("DOP39 fails on engines below CI").

1. The DOP39 note for an old floor becomes `engines ${r.engines} allows Node ${floor} while CI and .nvmrc test ${v}: raise the floor`, with `floor` the floor's major. Add a one-line comment above the loop saying the floor is the oldest Node a host may run, so it must not be older than the version tested.
2. Nothing else changes.

Tests (append): DOP39 with `engines: '>=18'` and a CI version `20` has a note containing "allows Node 18".

Files: examples/devops-studio/scripts/checks-rules-runtime.mjs, tests/devops-studio-checks.test.ts
