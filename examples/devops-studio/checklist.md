# Production-readiness checklist (DOP01-DOP42)

The checks `scripts/checks.mjs` runs on `facts.json`. Each check has:

- **Level**: `blocker`, `should` or `later`, once the check applies to the project.
- **Tier**: the maturity tier from which the check applies (0 prototype, 1 first customers, 2 growth, 3 enterprise
  or regulated; see [cards/README.md](cards/README.md#maturity-tiers)). Below that tier the check is reported as
  `later` with the tier it starts at: a two-person startup is not told to buy what a bank needs.
- **Decided by**: `code` (pass or fail from the facts), `hint` (the facts suggest an answer, an expert confirms), `expert` (code cannot tell: always open).
- **Applies to**: the repo roles it is checked on. A repo whose role is not listed gets `n/a` for that check.
- **Owner**: the expert who receives it when it is open or failed.
- **Source**: the practice behind it, listed in the [README](README.md#sources).

A check passes only on evidence: a path and a line, or a scanner result. No evidence is `open`, never `pass`.

## Context the checks read

Code cannot tell these; the user states them in the context form ([context-example.md](context-example.md)), and
the lead confirms the repo roles the inventory guessed.

- **Profile and tier**: who builds the project and what it promises (organisation, team, budget, load,
  availability, regulation, data, deadline, skills, cloud), as defined in [cards/README.md](cards/README.md#the-project-profile).
  The profile places the project on a maturity tier, and each check applies from its own tier.
- **Stage**: `prototype`, `pre-production` (nothing real in production yet) or `production`. A `blocker` is
  required at the project's tier; when it is due comes from [PROC-ROADMAP](cards/PROC-ROADMAP.md): the launch
  gate (its step 1) before the first customer or the first real data, the other blockers within the first
  month. In `production` an open blocker is due now.
- **Deploy model**: `manual` (a person deploys from a runbook) or `pipeline` (CI deploys). Checks about deploy
  gates accept either form.
- **Artifact**: `commit` (the host runs a git checkout), `image` (containers) or `package`. Supply-chain checks
  follow it.
- **Plan features**: whether the code host offers branch protection and environment reviewers on these repos.
  A feature the plan does not offer makes its check (DOP06, DOP18) `unavailable`, never `fail`; so does a second
  reviewer for a one-person team (DOP06 when `org` is `solo`).
- **Repo roles**: `service` (a deployed API or worker), `mcp-server` (a deployed MCP server; also a service),
  `iac` (infrastructure code), `ops` (automation, docs, decisions), `static-site` (published files),
  `library`. A repo can have more than one.

## Statuses

| Status | Meaning |
|---|---|
| `pass` | the evidence meets the rule |
| `fail` | the evidence breaks the rule, with the path and line that show it |
| `open` | code cannot decide; the owner expert must. A check decided by `hint` is always `open`, and its `lean` (`pass` or `fail`) says what the evidence suggests: a lead for the expert, never a verdict |
| `n/a` | the check does not apply to this repo's role, stage or artifact |
| `unavailable` | the rule needs a feature the plan does not offer; the expert proposes a compensating control |
| `not-run` | DOP12 only: gitleaks did not run (not installed, failed, or its config is missing); never read as a pass. The other scanners add findings or counts to their checks when they run, and the scorecard lists every scanner that did not run |

Across repos a check is `fail` if any repo where it applies fails; the evidence keeps the repo of each item.

## Source control and CI

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP01 | CI runs the repo's checks on every pull request to the default branch | blocker | 1 | code | service, iac, ops, static-site, library | cicd | SSDF PO.3 |
| DOP02 | Every manifest that declares dependencies has a committed lockfile; IaC commits its provider lock | blocker | 1 | code | all | cicd | Scorecard Pinned-Dependencies |
| DOP03 | Third-party CI actions are locked to a commit (Actions lockfile or full SHA) | should | 1 | code | all | cicd | GitHub Actions secure use |
| DOP04 | Workflows declare least-privilege `permissions` for the CI token, and never run a pull request's code with secrets or cloud credentials (`pull_request_target` or `workflow_run` that checks out the PR head) | should | 1 | code | all | cicd | GitHub Actions secure use; Scorecard Token-Permissions |
| DOP05 | Cloud access from CI uses OIDC, not long-lived keys stored as secrets | should | 2 | hint | all | cicd | GitHub Actions secure use |
| DOP06 | The default branch requires the checks to pass and a review by someone other than the author | blocker | 1 | code (needs `gh`) | all | cicd | Scorecard Branch-Protection; DORA Art. 9 |

## Tests

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP07 | Tests exist and CI runs them | blocker | 1 | code | service, static-site, library, ops | testing | SSDF PW.8 |
| DOP08 | Integration tests run in CI against a real database of the production version (a CI service container is enough), next to the fast hermetic tests | blocker | 1 | hint | service | testing | Testcontainers; engineering judgement |
| DOP09 | Coverage of the critical files (money, auth) is visible on the pull request; no percentage gate | later | 2 | code | service, library | testing | engineering judgement |
| DOP10 | The public API has a spec in the repo, and tests check the routes against it | should | 2 | hint | service | testing | OWASP API9:2023 |
| DOP32 | The capacity of one instance is stated, from a load test with thresholds (from a laptop at tier 1, in CI from tier 2) | should | 1 | code | service | testing | k6 |

## Build, artifact and supply chain

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP11 | The service runs unprivileged and supervised: a non-root user, a restart policy that backs off or stops after a limit (systemd `StartLimit*`, pm2 `max_restarts`; Docker and Kubernetes back off on their own), no paths into another user's home. Containers: pinned base, non-root `USER`, multi-stage, hadolint clean | blocker | 1 | code | service | runtime | hadolint; systemd.exec; engineering judgement |
| DOP12 | No secrets in the repo or its history (scanner, with custom rules for the project's key formats); `.env` files are git-ignored | blocker | 0 | code | all | security | gitleaks; SSDF PS.1 |
| DOP13 | Dependencies are scanned for known vulnerabilities in CI, and updates are automated | blocker | 1 | code | service, library, static-site | security | osv-scanner; SSDF RV.1 |
| DOP14 | The deployed artifact is identifiable: a tag per deploy and the running revision reported (health or log); from tier 2, for `image`/`package`, an SBOM and a signature or provenance | should | 1 | code | service | release | SLSA Build L2; Syft; Cosign |
| DOP15 | Static analysis runs in CI (CodeQL where the plan offers it, Semgrep otherwise) | should | 2 | code | service, library | security | SSDF PW.7 |

## Environments and release

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP16 | Configuration comes from the environment: no credentials, remote hosts or absolute host paths in code or runtime config (loopback binds are fine) | blocker | 1 | hint | service | release | engineering judgement |
| DOP17 | A staging environment runs the same artifact and infrastructure code as production, on synthetic data; created on demand is fine | should | 1 | expert | service | release | DORA Art. 24-25 |
| DOP18 | A production change has a second person or a recorded go: environment reviewers with a pipeline, a runbook with a recorded go and revision with a manual deploy | blocker | 1 | code | service | release | DORA Art. 9 (change management) |
| DOP19 | Schema and data changes are versioned and recorded per environment (a migration tool, or idempotent scripts with an applied-changes record), dry-run by default; rollback is backward compatibility plus restore | blocker | 1 | hint | service | release | engineering judgement |
| DOP20 | Infrastructure is code: validated in CI, provider lock committed, state locked and encrypted (or kept by the stack service, as CloudFormation does), production state separate from staging | should | 2 | code | all | runtime | SSDF PO.5 |
| DOP34 | The service refuses to boot with unsafe config: every variable it reads is in the example file, missing or example values fail, security settings fail closed | blocker | 1 | hint | service | release | engineering judgement |

## Runtime

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP38 | The process stops cleanly (closes the listener, drains, disconnects) within the supervisor's stop timeout | should | 1 | hint | service | runtime | engineering judgement |
| DOP39 | The runtime version on the hosts is the one CI tests (`.nvmrc`, `engines`, unit, image) | should | 1 | hint | service | runtime | engineering judgement |
| DOP42 | The edge (reverse proxy, TLS, real client IP, body and rate limits at the edge) is configured in a repo | should | 1 | expert | service | runtime | engineering judgement |

## Data

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP21 | Connections use TLS and authentication, with one least-privilege user per service; credentials come from the environment | blocker | 1 | hint | service | data | MongoDB security checklist |
| DOP22 | Backups are automatic, stored off-cluster, and a restore has been tested against the stated recovery time | blocker | 0 | expert | service | data | MongoDB backups; DORA Art. 12 |
| DOP23 | Indexes for the API's queries are declared (in migrations, the ORM schema or index scripts), and unique constraints are verified applied in each environment | should | 1 | hint | service | data | PostgreSQL indexes; MongoDB production notes |
| DOP24 | Writes that move money or state are durable and atomic: a transaction where several rows or documents change together, and the engine's durable write setting (PostgreSQL `synchronous_commit` on, MySQL `innodb_flush_log_at_trx_commit=1`, MongoDB majority write concern) | blocker | 1 | hint | service | data | PostgreSQL WAL; MongoDB production notes |
| DOP25 | Fields that need more than disk encryption are named, and protected (application-level encryption with a managed key, `pgcrypto`, MongoDB client-side field level or Queryable Encryption) | should | 3 | expert | service | data | MongoDB security checklist |
| DOP37 | Retention is decided per data class and enforced (a scheduled deletion job, dropped partitions or TTL indexes where deletion is allowed) | should | 1 | expert | service | data | engineering judgement |
| DOP40 | A database shared by several repos has one schema source and a drift check in CI | should | 2 | hint | service | data | engineering judgement |

## API and runtime security

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP26 | Every route authenticates, and authorizes per function and per object; authorization has tests | blocker | 0 | expert | service | security | OWASP API1, API2, API5:2023; ASVS |
| DOP33 | Abuse resistance: a rate limit runs before credential checks, credential lookup is indexed (never a scan with a slow hash), request bodies are bounded | blocker | 1 | hint | service | security | OWASP API4:2023 |
| DOP41 | An MCP server issues least-privilege tokens by default, authenticates its transport, and audits tool calls | blocker | 1 | hint | mcp-server | security | engineering judgement |
| DOP27 | A dynamic scan (OWASP ZAP) runs against staging; needs DOP10 and DOP17 first | later | 2 | code | service | security | OWASP ZAP; DORA Art. 24 |

## Observability and operations

| Id | Check | Level | Tier | Decided by | Applies to | Owner | Source |
|---|---|---|---|---|---|---|---|
| DOP28 | Health reports a failed dependency with a non-2xx status, and something outside the process probes it | blocker | 1 | hint | service | observability | engineering judgement |
| DOP29 | Every request has an id in the logs, and logs never contain secrets or personal data | blocker | 1 | hint | service | observability | OWASP API10:2023 |
| DOP35 | Logs are structured and bounded (rotation, retention) | should | 1 | hint | service | observability | engineering judgement |
| DOP36 | Alerts have an owner and a channel; silent failures (a stopped unit, a stale backup) raise one | blocker | 1 | expert | service | observability | Google SRE workbook |
| DOP30 | Service-level indicators are measured; SLOs and burn-rate alerts once there is real traffic | should | 2 | expert | service | observability | Google SRE workbook |
| DOP31 | Runbooks exist for deploy, rollback, restore and the first response to an incident | blocker | 1 | expert | service | observability | DORA Art. 17 |

## Facts each check reads

Written so the script and its tests share one table: `scripts/checks.mjs` reads the `facts` column names.

| Id | Facts | Pass when |
|---|---|---|
| DOP01 | `ci[].triggers`, `ci[].runs` | a workflow triggers on `pull_request` (or a GitLab `merge_request_event`) and runs the repo's test or check command (`pull_request_target` alone does not count); `open` when the run is only on a non-hosted `runs-on` label, or only in another CI system's file (Travis, CircleCI, Bitbucket, Azure, Jenkins): the file alone does not show the project is connected |
| DOP02 | `manifests[].dependencies`, `manifests[].lockfile`, `iac[].lockfile` | every manifest with dependencies has a lockfile; every IaC root has `.terraform.lock.hcl` |
| DOP03 | `ci[].uses[]`, `ci_lockfile` | with `.github/workflows/actions.lock`, every reusable workflow (`.github/workflows/` in the path) has a 40-character SHA ref; without it, every action outside the repo has one; `n/a` without a GitHub workflow |
| DOP04 | `ci[].permissions`, `ci[].untrustedCheckout` | every workflow sets `permissions` at the top or on every job; a privileged trigger that checks out the PR head fails |
| DOP05 | `ci[].uses[]`, `ci[].secrets[]`, `ci[].idToken` | hint: a cloud login action with an access-key secret fails, with `id-token: write` passes; no cloud login is `n/a` |
| DOP06 | `repo.protection`, `context.plan`, `context.profile.org` | `unavailable` when the context says the plan has no branch protection, or the profile's `org` is `solo` (no second person can review: required checks plus a recorded self-review compensate); otherwise `open`: the scripts do not call the code host, the lead checks the settings with `gh api` |
| DOP07 | `tests.suites[]`, `ci[].runs` | a test command exists and a workflow runs it (same `open` cases as DOP01) |
| DOP08 | `ci[].services[]` | hint: a database service container in a workflow; Testcontainers is not detected (`open`) |
| DOP09 | `ci[].runs` | a coverage flag or report step; `open` when that workflow gates on a percentage (`--fail-under`, `--check-coverage`, `coverageThreshold`) |
| DOP10 | `openapi[]` | hint: a spec exists; tests against it are an expert's call |
| DOP11 | `supervisor[]`, `dockerfiles[]`, `scanners.hadolint` | each pm2 app or systemd unit sets a non-root user and a restart limit and has no `/root` or other-home path; each Dockerfile: `USER` not root (the final stage's; `open` when the user is only inherited from the base or only a manifest's `runAsNonRoot` covers it), base by digest or exact tag (an ARG default counts), more than one `FROM` (one is a note), no hadolint error |
| DOP12 | `scanners.gitleaks`, `env_files[]` | gitleaks ran with no finding and every `.env*` file except examples is ignored; `not-run` without gitleaks |
| DOP13 | `ci[].runs`, `ci[].uses[]`, `update_bots[]` | a dependency audit step that blocks (not `continue-on-error: true`; `npm audit`, osv-scanner, trivy) and a Dependabot or Renovate config; every bot found is listed |
| DOP14 | `context.artifact`, `deploy.tags`, `health[].revision`, `ci[].runs` | a deploy script that tags (runbooks are not read) and a health route file that mentions a revision; from tier 2, for `image`/`package`, also an SBOM step and a Cosign or attestation step |
| DOP15 | `ci[].uses[]`, `ci[].runs` | Semgrep in a workflow, or CodeQL when `context.plan.codeScanning` is true (`unavailable` when false, `open` when unknown); with neither in CI, `fail` only when code scanning is known to be off, else `open` (CodeQL default setup is a repository setting) |
| DOP16 | `config.hardcoded[]`, `supervisor[].homePaths` | hint: no literal credentials, non-loopback hosts or absolute home paths in code and runtime config; loopback binds pass |
| DOP18 | `ci[].environments[]`, `deploy.runbooks[]`, `context.deploy` | `pipeline`: a production environment exists (`unavailable` if the plan lacks reviewers; whether it has them is the lead's `gh api` check); `manual`: a deploy, rollback or runbook file exists (its content is the expert's call) |
| DOP19 | `migrations` | hint: a migration tool, or a scripts folder with an applied-changes record; `fail` when change scripts are git-ignored |
| DOP20 | `iac[]`, `ci[].runs` | a workflow validates the IaC, the provider lock is committed, the backend sets locking and encryption (a `cloud {}` block, `backend "remote"`, `"gcs"` and `"azurerm"` do it themselves; no backend block is local state and fails); roots whose providers are only monitoring services (Checkly, Datadog, Grafana, PagerDuty and the like) are monitoring, not the platform; no IaC is `open` from tier 2, else `n/a` |
| DOP21 | `mongo.uris[]` | hint: no credentials in a literal URI; `tls` or `mongodb+srv`; read as "no evidence of failure", the cluster settings stay open |
| DOP23 | `mongo.indexes[]`, `ci[].runs` | hint: index declarations exist and a CI step mentions indexes |
| DOP24 | `mongo.writeConcern[]`, `mongo.transactions[]` | hint: write concern and transaction use on the write paths |
| DOP27 | `ci[].uses[]`, `ci[].runs` | a ZAP step |
| DOP28 | `health[]` | hint: a health route exists and its code returns a non-2xx status on a failed dependency check; the probe is an expert's call |
| DOP29 | `logging.requestId`, `logging.redaction` | hint: a request id middleware and a redaction step |
| DOP32 | `ci[].runs`, `load_tests[]` | a k6, JMeter or Locust file; from tier 2 also a CI step that runs k6, Gatling or Locust; thresholds are the expert's call |
| DOP33 | `security.rateLimits[]`, `security.credentialLookups[]` | hint: fails on a lookup that loads many rows and compares each with a slow hash; otherwise a rate-limit call passes (its order and body limits are the expert's call) |
| DOP34 | `env_files[]`, `config.bootCheck` | hint: an example env file and a boot check exist; whether they cover every variable is the expert's call |
| DOP35 | `logging.libs[]`, `supervisor[].logRotation` | hint: a structured logger and log rotation |
| DOP38 | `shutdown[]`, `supervisor[].stopTimeout` | hint: a SIGTERM handler; a missing stop timeout is a note |
| DOP39 | `runtime.nvmrc`, `runtime.engines`, `runtime.ciVersions`, `supervisor[].nodeVersion` | fail when the `engines` floor is below `.nvmrc` or CI, or a unit's Node major differs from CI; otherwise `open` (images are not read) |
| DOP40 | `mongo.schemas[]` | pass with no schema file; otherwise `open` for the expert, with `map.sharedSchemas` |
| DOP41 | `mcp.defaultScopes`, `mcp.transportAuth`, `mcp.audit` | hint: default scopes are read-only, the HTTP transport requires a token, tool calls are logged |

Checks not in this table (DOP17, DOP22, DOP25, DOP26, DOP30, DOP31, DOP36, DOP37, DOP42) are `expert`: always open, sent to their owner.
