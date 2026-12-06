# 499-05: plan.mjs reads the team's issues, milestones and open PRs into facts.json

Rules: English only; edit only Files; plain functions, comments say why; JavaScript ESM in the script, TypeScript under vitest in the test, no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file and tests/devops-studio-inventory.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: a DevOps Studio report proposed as new work what the team already tracked in milestones with due dates, and called "not checked" vulnerabilities the team had open issues for. The tower node `inventory.plan` (examples/devops-studio/devops-studio.tower.yaml) reads the team's plan before any expert. Read that node, examples/devops-studio/scripts/repos.mjs (scope.json, written by step 04), examples/devops-studio/scripts/facts.d.mts (the facts shape) and how examples/devops-studio/scripts/scanners.mjs merges into an existing facts.json.

1. New examples/devops-studio/scripts/plan.mjs: `node plan.mjs --run <dir> [--from <fixtures dir>]`. For each repo of `<dir>/scope.json` with status `cloned`, GET only, through `execFileSync('gh', ['api', '--paginate', ...])`:
   - `repos/<fullName>/issues?state=open&per_page=100`, dropping entries that have `pull_request` (those are PRs);
   - `repos/<fullName>/milestones?state=all&per_page=100`;
   - `repos/<fullName>/pulls?state=open&per_page=100`.
   With `--from`, read `<fixtures>/<name>.issues.json`, `<name>.milestones.json` and `<name>.pulls.json` instead (a missing file is an empty array). Never fetch or store issue or PR bodies or comments: titles and metadata only (they are enough to tie a step to an issue, and keep private text out of the run).
2. Roadmap files: paths, relative to the repo, of `ROADMAP.md`, `roadmap.md`, `docs/ROADMAP.md` and `docs/roadmap*.md` that exist in the clone.
3. Shape, merged into `<dir>/facts.json` under the key `plan` (the rest of the file is kept as it is; facts.json must exist, otherwise exit 2 with `run inventory.mjs first`):
   `{ fetchedAt, repos: { <name>: { issues: [{ number, title, labels: [names], milestone: title|null, updatedAt }], milestones: [{ number, title, state, dueOn, open, closed }], pulls: [{ number, title, draft, updatedAt }], roadmaps: [paths] } } }` (open and closed from open_issues and closed_issues; dueOn is due_on or null). Export `planFor(name, raw)` that builds one repo's entry from the three raw arrays and the roadmap paths, so the test can call it without gh.
4. Prints one line per repo `<name> issues <n> milestones <open>/<all> PRs <n> roadmaps <n>` and exits 0. A gh error on one repo prints `<name> plan unavailable: <first line of the error>` and stores `{ error }` for it; the others go on.
5. Add the `plan` field (optional) to the facts type in examples/devops-studio/scripts/facts.d.mts and write examples/devops-studio/scripts/plan.d.mts.
6. New tests/devops-studio-plan.test.ts, temp folder: a run with scope.json (one `cloned` repo `api` with a clone folder holding `ROADMAP.md` and `docs/roadmap-2027.md`, one `excluded` repo), a facts.json `{ "repos": [] }` and fixtures: issues with one issue (number 3, labels [{name:'ci'}], milestone {title:'CI/CD'}) and one PR-shaped entry (has `pull_request`), milestones with one open (due_on set, open_issues 2, closed_issues 1), pulls with one draft. Cases:
   - planFor keeps 1 issue with labels `['ci']` and milestone `CI/CD`, drops the PR-shaped one, maps the milestone counts and due date, and keeps no `body` field even when the raw issue has one;
   - the CLI with `--from` writes facts.json with `repos` unchanged and `plan.repos.api` (issues 1, milestones 1, pulls 1, roadmaps both paths), no entry for the excluded repo, exit 0;
   - without facts.json it exits 2 and prints `run inventory.mjs first`.

Files: examples/devops-studio/scripts/plan.mjs +, examples/devops-studio/scripts/plan.d.mts +, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-plan.test.ts +

Continuation: the previous run of this step left plan.mjs, plan.d.mts, facts.d.mts and the test in place: keep that work. The full check failed only on `tests/devops-studio-plan.test.ts(6,1): error TS2578: Unused '@ts-expect-error' directive.`: plan.d.mts types the import now, so remove that directive. Change nothing else unless the step's test fails.
