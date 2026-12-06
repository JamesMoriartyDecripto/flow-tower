# 499-09: ready.mjs reads the key scanners.mjs writes

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases; never rewrite or empty an existing test. Verify: run tests/devops-studio-ready.test.ts and tests/devops-studio-scanners.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: a real run showed every repo as `<name>: osv-scanner did not run (absent)` although osv-scanner ran on all of them. examples/devops-studio/scripts/scanners.mjs:71 stores its result under the key `osv` (`  osv(repo) {`), and examples/devops-studio/scripts/ready.mjs:19 reads `notRun(repo, 'osv-scanner')`. The step 07 task named the wrong key.

1. In examples/devops-studio/scripts/ready.mjs read `repo.scanners.osv`, keeping the printed name `osv-scanner` in the gap line (`<name>: osv-scanner did not run (<reason>)`), which is what the user installs. Take the scanner key and the printed name from one small table so the two cannot drift again.
2. In tests/devops-studio-ready.test.ts: change the fixtures that set `'osv-scanner'` to set `osv` (this is the one edit to existing cases allowed, because the fixtures used the wrong key); append a case that builds a repo's `scanners` with `runScanners` from examples/devops-studio/scripts/scanners.mjs is NOT required; instead append a case asserting that every scanner name `ready.mjs` reads is a key the facts of scanners.mjs use: read examples/devops-studio/scripts/scanners.mjs as text and check it contains `  osv(repo) {` and `  gitleaks(repo) {`.

Files: examples/devops-studio/scripts/ready.mjs, tests/devops-studio-ready.test.ts
