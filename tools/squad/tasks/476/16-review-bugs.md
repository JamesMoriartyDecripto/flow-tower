# 476-16: two bugs the drift review found

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/detect-files.mjs (migrationsInfo, scriptIgnored), detect-ci.mjs (parseGitlabCi), checks-rules.mjs (DOP04, DOP19) and their tests.

Two bugs a review of the code found. Fix each at its cause; append tests (never rewrite the files).
1. DOP19 fails "change scripts are git-ignored" on any repo whose manifest has an npm script named like `migrate`: `migrationsInfo` sets `ignored` from the script name. `ignored` must be true only when a .gitignore pattern matches a migrations folder or a change-script path; a `migrate` npm script alone sets nothing.
2. DOP04 fails every GitLab repo, because parseGitlabCi sets `permissions: 'none'` (GitLab has no per-workflow token permissions). Give GitLab entries `permissions: null`; DOP04 ignores entries with null permissions and is n/a for a repo with only GitLab CI.
Tests: a package.json with a `migrate` script and no .gitignore match -> ignored false; a .gitignore listing `scripts/migrations/` -> ignored true; a repo with only .gitlab-ci.yml -> DOP04 n/a.

Files: examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-files.test.ts, tests/devops-studio-checks.test.ts
