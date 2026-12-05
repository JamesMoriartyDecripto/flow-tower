# 480-27: checks that claim what was not checked, findings files grounded

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (checks-rules.mjs is near it: put a new helper in checks-rules-runtime.mjs only if checks-rules.mjs would pass 300); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the third evaluation round on seven repos found results that state more than the scripts checked, and a hole in the grounding check:
- the experts' findings files write each finding as a `###` heading (`### F1 · DOP24 · ...`), but check-grounded only counts entries that start with a bold `**DOP` or `**new`, so an uncited finding in a findings file prints "grounded";
- a `(changed)` or `(new)` mark on a citation with a line (`api/compose.yml:21 (changed)`) is reported "file not found", which sends the lead looking for a file that exists;
- DOP12 passes with the text ".env files ignored" in a repo that has no .env file at all;
- DOP09 passes a coverage step that is a percentage gate (`--fail-under=90`), which the check's own text rules out;
- DOP15 fails "no CodeQL or Semgrep in CI" when the plan's code scanning is unknown, though CodeQL default setup is a repository setting the code cannot show;
- DOP01 and DOP07 pass on a CI file of a hosted service other than GitHub or GitLab (a `.travis.yml` for travis-ci.org, which shut down in 2021): a config file alone does not show that anything runs;
- DOP20 reports "backend lacks locking or encryption" for a Terraform root with no backend block at all (local state), and fails a root whose providers are only monitoring services (Checkly probes) as if it were the platform;
- `summary.notRun` counts checks, while `summary.scanners.*.notRun` lists scanners: four runs read the 0 as "every scanner ran".

Read examples/devops-studio/scripts/check-grounded.mjs, checks-rules.mjs, checks.mjs, checks.d.mts, detect-ci.mjs (RUN_KINDS), detect-files.mjs (terraform roots in `iac`), and tests/devops-studio-grounded.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-files.test.ts.

1. check-grounded, uncited entries: under `## Findings`, an entry also starts at a heading of level 3 to 6 whose text holds a check id (`DOP\d\d`) or the word `new`; a heading without either (`### CI/CD`, a group in the report) still opens no entry. Such an entry with no resolving citation is `uncited`, as bold entries are.
2. check-grounded, marks with a line: a `(new)` or `(changed)` citation whose path ends in `:<digits>` or `:<digits>-<digits>` is `missing` with reason "no line in a (new) or (changed) mark", whether or not the file exists.
3. DOP12 pass text: "gitleaks clean and .env files ignored" only when the repo has an env file; with none, "gitleaks clean; no .env file in the repo".
4. DOP09: a new RUN_KINDS entry `coverage-gate` for a percentage gate (`--fail-under`, `--cov-fail-under`, `fail_under`, `--check-coverage`, `coverageThreshold`). A coverage step in a job whose runs include `coverage-gate` is `open` with note "coverage gate at a percentage: the check asks for visibility, not a gate"; a coverage step without one passes as today.
5. DOP15: no Semgrep and no CodeQL workflow is `fail` only when `ctx.plan.codeScanning === false`; otherwise `open` with note "no Semgrep or CodeQL workflow: CodeQL default setup is a repository setting, to verify". The rest of DOP15 is unchanged.
6. DOP01 and DOP07 (decideRun): a hosted run passes only in a GitHub or GitLab CI file. A hosted run in another system's file (travis, circleci, bitbucket, azure, jenkins) is `open` with the existing note "<system> file present: verify the project is connected". Change the existing travis assertion in tests/devops-studio-checks.test.ts only if it expected a pass.
7. Terraform roots: detect-files sets `monitoringOnly: true` on a terraform `iac` entry when it declares providers and every provider source or `provider "<name>"` block names one of checkly, datadog, grafana, pagerduty, betteruptime, uptimerobot, newrelic, sentry, statuscake, opsgenie. DOP20 leaves those roots out of the platform code (as it does compose) and adds a note "monitoring as code, not the platform: <path>"; a repo whose only roots are monitoring then follows the existing no-infrastructure-code branch, with that note kept.
8. DOP20, no backend: a terraform root whose `backend` is null gets note "no backend block: local state" with no line, instead of "backend lacks locking or encryption".
9. checks.mjs: rename `summary.notRun` to `summary.checksNotRun` (it counts checks with status `not-run`), in checks.d.mts too. `summary.scanners` is unchanged.

Tests (append):
- grounded: `## Findings\n\n### F1 · DOP24 · x\n- no citation here\n` gives one `uncited`; `## Findings\n\n### CI/CD\n\n- **DOP01 · y** \`api/src/a.js:1\`\n` gives none.
- grounded: `` `api/src/a.js:2 (changed)` `` is missing with "no line in a (new) or (changed) mark".
- checks: DOP12 with no env files and a clean gitleaks has the "no .env file in the repo" note.
- checks: DOP09 with a run whose kinds are `['test', 'coverage', 'coverage-gate']` is `open`; with `['test', 'coverage']` it passes.
- checks: DOP15 with no static analysis is `open` when `plan.codeScanning` is undefined and `fail` when it is false.
- checks: DOP01 on a `.travis.yml` hosted test run with no GitHub file is `open`.
- files: a terraform folder whose `main.tf` declares `required_providers { checkly = { source = "checkly/checkly" } }` is `monitoringOnly: true` (declared optional on `IacFact` in facts.d.mts); one with `hashicorp/aws` is not. checks: DOP20 on a repo whose only root is monitoring-only has the "monitoring as code" note and no "backend" note.
- checks: DOP20 on a terraform root with providers, a lock file and `backend: null` has the note "no backend block: local state".
- checks: the scorecard summary has `checksNotRun` and no `notRun` key.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/checks.d.mts, examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-grounded.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-files.test.ts
