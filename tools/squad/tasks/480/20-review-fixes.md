# 480-20: review fixes for steps 13-19

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (new logic goes in its own detect-*.mjs file, not in inventory.mjs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): a fresh reviewer read steps 13-19 and confirmed each item below with a run. Several turn a security check into a false pass, or send the expert the wrong way. The scripts only READ the target repos.

Read the files below and their tests (tests/devops-studio-*.test.ts).

1. detect-container.mjs `podSecurity`: ignore YAML comment lines (first non-space character `#`) and files under test paths (`isTestPath`). `helm create`'s values.yaml has `# runAsNonRoot: true`, which today hides a root image.
2. check-grounded.mjs `--drafts`: resolve the draft path and accept it only when it stays inside the drafts folder (`resolve(drafts, cite)` starts with `resolve(drafts) + sep`); otherwise missing "no draft". A citation with `..` segments is always missing.
3. detect-ci.mjs `gatedTo`: set it only when every job in the workflow carries the same `if: github.repository == '<x>'` gate; one gated job (a publish job) leaves the workflow ungated.
4. checks-rules-runtime.mjs DOP38: skip `shellEntrypoints` of Dockerfiles that DOP11 skips (`test`), and of Dockerfiles whose name ends in `.dev`, `.development`, `.local` or `.test`, or that sit under a test path.
5. detect-ci-other.mjs Azure: `pr: none` (or `pr: []`) gives no pull_request trigger; no `pr:` key gives `pull_request` (Azure builds pull requests by default for GitHub and Bitbucket repos).
6. detect-code.mjs health routes: the names `status`, `up` and `ping` count only as the whole path (`'/status'`, `"/up"`), never as a prefix (`/status/:jobId`, `status/<int:pk>/`). A client call (`api.get(`, `axios.get(`, `fetch(`, `http.get(`) is not a route line.
7. inventory.mjs plan flags: the plan is the word right after "GitHub" (`GitHub Free`, `GitHub Pro`, `GitHub Team`, `GitHub Enterprise`), not any loose word (`a team of three`).
8. detect-ci-other.mjs CircleCI: the `docker:` list of a job ends at the first line indented no deeper than `docker:`; the first image is the job's own, and only the following images are services.
9. detect-ci-other.mjs Jenkins: `sh '''` / `sh """` blocks: classify each body line until the closing quotes.
10. ecosystems.mjs `isTestPath`:
    - `e2e`, `cypress`, `playwright` and `spec` count as test folders only when no `src`, `lib`, `app`, `pkg` or `internal` folder comes before them;
    - a file named `openapi.*` or `swagger.*` is never a test;
    - `*Test.java`/`*Tests.cs` need a lowercase letter or digit before `Test` (`UserServiceTest.java` yes, `ABTest.java` no).
    Test, tests, __tests__, __mocks__, fixtures and testdata stay as they are.
11. detect-code.mjs comment stripping:
    - a `#` line is a comment only in py, rb, ex, exs, sh and yaml files (JS private members start with `#`);
    - track `/* ... */` blocks across lines in js, ts, java, go, cs, php, kt, scala and rs files, so every line inside one is blanked.
12. Minor:
    - `const { PORT = 3000, ...rest } = process.env` records PORT, not `...rest`;
    - checks-rules.mjs reads `repo.platformChecks ?? []`, so facts written before step 15 still score;
    - `untrustedCheckout` only from a step that uses `actions/checkout` with that `ref:`/`repository:`, or a `run:` line with `gh pr checkout` or `git checkout`/`git fetch` of the head ref.

Tests (append), one per item. Use the reviewer's cases:
- values.yaml with only `# runAsNonRoot: true`: no podSecurity;
- draft citation `r/../../etc/passwd (new)`: missing;
- a workflow with an ungated test job and a gated publish job: gatedTo null;
- Dockerfile.dev with `CMD npm run dev`: no DOP38 fail;
- azure `pr: none`: no trigger, and no key: pull_request;
- `router.get('/status/:jobId'`: no health; `router.get('/status'`: health;
- "GitHub Free, private repos, a team of three": Free flags;
- CircleCI build (cimg/node) then lint (cimg/python), no blank line: no services;
- a Jenkins `sh '''` block holding `npm test`: kind test;
- `isTestPath` false for `src/e2e/encrypt.ts`, `packages/playwright/src/server.ts`, `api/spec/openapi.yaml` and `src/ABTest.java`; true for `e2e/login.spec.ts` and `src/UserServiceTest.java`;
- `  #limiter = rateLimit({max:5})` in a .js file is a rate limit;
- a `/*` block holding `app.get('/health', h)` gives no health;
- `...rest`: env reads PORT only;
- `workflow_run` with a non-checkout step `ref: ${{ github.event.workflow_run.head_sha }}`: no untrustedCheckout.

Files: examples/devops-studio/scripts/detect-container.mjs, examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/detect-ci-other.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/ecosystems.mjs, tests/devops-studio-runtime.test.ts, tests/devops-studio-grounded.test.ts, tests/devops-studio-ci.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-inventory.test.ts, tests/devops-studio-ecosystems.test.ts
