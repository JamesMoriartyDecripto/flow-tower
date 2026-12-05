# 480-47: CI matrices, revision words, the DOP11 pass text

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): the PR review of #479 found three results that claim more than the facts show:
- DOP39 pools the code's runtime pins (`runtime.pins`: Dockerfile, `.nvmrc`, `.python-version`...) with the CI pins (`runtime.ciPins`) and requires them all to agree, so a CI matrix that tests two versions (`python-version: ['3.11', '3.12']`) fails, though testing several versions is good practice.
- detect-code.mjs sets the health `revision` fact when the file holds the bare word `version` anywhere, so a health route that never reports a build id counts for DOP14 (decided by code).
- DOP11 passes a repo that has only Dockerfiles with the evidence "unprivileged and supervised", though nothing supervises it.

Read examples/devops-studio/scripts/checks-rules-runtime.mjs (DOP39 "Two stated versions", DOP11 end), detect-code.mjs (`revision`), and tests/devops-studio-checks.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-ecosystems.test.ts.

1. DOP39 per ecosystem: the non-floor `pins` must agree among themselves as today; CI pins need not agree with each other; when CI pins exist for the ecosystem, each non-floor pin must match the key of at least one CI pin, otherwise a finding `<eco> <pin> is not among the versions CI tests (<ci versions>)` on the pin, plus one entry per CI pin of that ecosystem (its path and line, note `<eco> <version> in CI`), as today's mismatch cites both sides: tests/devops-studio-ecosystems.test.ts ("fails DOP39 when python pin and CI disagree") expects the CI file among the evidence and must keep passing. Floors keep today's rule, checked against both lists.
2. detect-code `revision`: true for `GIT_SHA`, `GIT_COMMIT`, `COMMIT_SHA`, `SOURCE_VERSION`, `APP_VERSION`, `BUILD_ID`, `npm_package_version`, `RELEASE`, or a `version` key or variable assigned or returned (`version:`, `version =`, `"version":`); not for the bare word.
3. DOP11 pass evidence: "unprivileged and supervised" only when a supervisor was judged; with only images, "unprivileged image".

Tests (append):
- checks: DOP39 with pins `[{ ecosystem: 'python', version: '3.12', path: 'Dockerfile', line: 1, floor: false }]` and ciPins `3.11` and `3.12` (two entries) has no python finding; with ciPins `3.10` and `3.11` it has one finding containing "is not among the versions CI tests".
- code: a health file `app.get('/health', (q, r) => r.json({ ok: true })) // version 2 of the API` has `revision` false; `r.json({ ok: true, version: process.env.GIT_SHA })` has it true.
- checks: DOP11 on a repo with one Dockerfile that sets a non-root USER, a pinned two-stage build and no supervisor passes with evidence "unprivileged image".

Files: examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/detect-code.mjs, tests/devops-studio-checks.test.ts, tests/devops-studio-code.test.ts
