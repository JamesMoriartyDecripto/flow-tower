# 499-10: hadolint is "not run: no Dockerfiles" when a repo has none

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases; never rewrite or empty an existing test. Verify: run tests/devops-studio-scanners.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: a real run on eight repos with no Dockerfile reported hadolint as run on all eight, on a machine where hadolint is not installed. examples/devops-studio/scripts/scanners.mjs:85 `    if (!repo.dockerfiles.length) return { ran: true, findings: [] };` says "ran" for a scan that never started, while actionlint, zizmor and checkov use `applies()` (line 109) and are recorded as not run with the reason.

1. In examples/devops-studio/scripts/scanners.mjs, add hadolint to `applies()`: `if (name === 'hadolint') return repo.dockerfiles.length > 0 || 'no Dockerfiles';`, and delete the early return at line 85, which `applies()` now covers.
2. Append to tests/devops-studio-scanners.test.ts a case: a repo with no Dockerfiles gets `scanners.hadolint` equal to `{ ran: false, reason: 'no Dockerfiles' }`. Build the repo the way the existing cases in that file do.

Files: examples/devops-studio/scripts/scanners.mjs, tests/devops-studio-scanners.test.ts
