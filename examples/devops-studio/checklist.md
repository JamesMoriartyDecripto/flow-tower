# Production-readiness checklist (DOP01-DOP32)

The checks `scripts/checks.mjs` runs on `facts.json`. Each check has:

- **Level**: `blocker` (fix before production), `should` (first 30 days), `later`.
- **Decided by**: `code` (pass or fail from the facts), `hint` (the facts suggest an answer, an expert confirms), `expert` (code cannot tell: always open).
- **Owner**: the expert who receives it when it is open or failed.
- **Source**: the practice behind it, listed in the [README](README.md#sources).

A check passes only on evidence: a path and a line, or a scanner result. No evidence is `open`, never `pass`.

## Source control and CI

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP01 | CI runs on every pull request to the default branch | blocker | code | cicd | SSDF PO.3 |
| DOP02 | Every package manifest has a committed lockfile | blocker | code | cicd | Scorecard Pinned-Dependencies |
| DOP03 | Third-party CI actions are pinned to a full commit SHA | should | code | cicd | GitHub Actions hardening |
| DOP04 | Workflows declare least-privilege `permissions` for the CI token | should | code | cicd | GitHub Actions hardening; Scorecard Token-Permissions |
| DOP05 | Cloud deploys authenticate with OIDC, not long-lived keys stored as CI secrets | should | hint | cicd | GitHub Actions hardening |
| DOP06 | The default branch is protected: required checks and a review by someone other than the author | blocker | code (needs `gh`) | cicd | Scorecard Branch-Protection; DORA Art. 9 |

## Tests

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP07 | Unit tests exist and CI runs them | blocker | code | testing | SSDF PW.8 |
| DOP08 | Integration tests run against a real MongoDB of the production version, not only mocks | blocker | hint | testing | Testcontainers MongoDB |
| DOP09 | Coverage is measured and visible on the pull request | later | code | testing | engineering judgement |
| DOP10 | The API has an OpenAPI spec in the repo, and tests check the routes against it | should | hint | testing | OWASP API9:2023 |

## Build and supply chain

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP11 | Dockerfiles: base image pinned, non-root user, multi-stage; hadolint clean | should | code | runtime | hadolint; Scorecard Pinned-Dependencies |
| DOP12 | No secrets in the repo or its history; `.env` files are git-ignored | blocker | code | security | gitleaks; SSDF PS.1 |
| DOP13 | Dependencies are scanned for known vulnerabilities in CI, and updates are automated | blocker | code | security | osv-scanner; SSDF RV.1 |
| DOP14 | Each release image has an SBOM and a signature or build provenance | should | code | security | SLSA Build L2; Syft; Cosign |
| DOP15 | Static analysis (CodeQL, Semgrep) runs in CI | should | code | security | SSDF PW.7 |

## Environments and release

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP16 | Configuration comes from the environment; no hosts, ports or credentials in code | blocker | hint | release | engineering judgement |
| DOP17 | A staging environment runs the same artifact and infrastructure code as production | blocker | expert | release | DORA Art. 24-25 |
| DOP18 | A production deploy needs the approval of a second person | blocker | code | release | DORA Art. 9 (change management) |
| DOP19 | Database migrations are versioned, run by the pipeline and backward compatible; rollback is documented | blocker | hint | release | engineering judgement |
| DOP20 | Infrastructure is code in a repo and validated in CI | should | code | runtime | SSDF PO.5 |

## MongoDB

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP21 | Connections use TLS and authentication; credentials come from a secret store, not from code | blocker | hint | data | MongoDB security checklist |
| DOP22 | Backups are automatic, and a restore has been tested in the last quarter | blocker | expert | data | MongoDB production notes; DORA Art. 12 |
| DOP23 | Indexes for the API's queries are declared in code or migrations | should | hint | data | MongoDB production notes |
| DOP24 | Writes that move money or state use a replica set, majority write concern and transactions where needed | blocker | hint | data | MongoDB production notes |
| DOP25 | Sensitive fields are encrypted beyond encryption at rest (client-side field level or Queryable Encryption) | should | expert | data | MongoDB security checklist |

## API security

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP26 | Every route authenticates and authorizes per object; requests are validated and rate-limited | blocker | expert | security | OWASP API1, API2, API4, API5:2023; ASVS |
| DOP27 | A dynamic scan (OWASP ZAP) runs against staging | should | code | security | OWASP ZAP; DORA Art. 24 |

## Observability and operations

| Id | Check | Level | Decided by | Owner | Source |
|---|---|---|---|---|---|
| DOP28 | Health and readiness endpoints exist and the platform uses them | blocker | code | observability | engineering judgement |
| DOP29 | Logs are structured, carry a request id, and never contain secrets or personal data | blocker | hint | observability | OWASP API10:2023 |
| DOP30 | Metrics and traces (OpenTelemetry), SLOs with alerts on them | should | expert | observability | Google SRE workbook |
| DOP31 | Runbooks and an incident process with classification and reporting duties | blocker | expert | compliance | DORA Art. 17-19 |
| DOP32 | A load test with thresholds runs before release | should | code | testing | k6 |

## Facts each check reads

Written so the script and its tests share one table: `scripts/checks.mjs` reads the `facts` column names.

| Id | Facts | Pass when |
|---|---|---|
| DOP01 | `ci[].triggers` | a workflow triggers on `pull_request` (or a GitLab `merge_request_event`) |
| DOP02 | `manifests[].lockfile` | every manifest has a lockfile next to it |
| DOP03 | `ci[].uses[]` | every action outside the repo has a 40-character SHA ref |
| DOP04 | `ci[].permissions` | every workflow sets `permissions` at the top or on every job |
| DOP05 | `ci[].uses[]`, `ci[].secrets[]` | hint only: a cloud login action with an access-key secret fails, with `id-token: write` passes |
| DOP06 | `repo.protection` | required checks and at least one required review; `open` without `gh` access |
| DOP07 | `tests.unit`, `ci[].runs` | a test folder or framework is present and a workflow runs the test command |
| DOP08 | `tests.integration` | hint: Testcontainers or a `mongo` service container in CI |
| DOP09 | `ci[].runs` | a coverage flag or report step |
| DOP10 | `openapi[]` | hint: a spec exists; tests against it are an expert's call |
| DOP11 | `dockerfiles[]`, `scanners.hadolint` | `USER` not root, base by digest or exact tag, more than one `FROM`, no hadolint errors |
| DOP12 | `scanners.gitleaks`, `env_files[]` | no gitleaks finding and every `.env*` file except examples is ignored |
| DOP13 | `ci[].uses[]`, `update_bots[]` | a dependency scan step and a Dependabot or Renovate config |
| DOP14 | `ci[].uses[]`, `ci[].runs` | a Syft or SBOM step and a Cosign or attestation step |
| DOP15 | `ci[].uses[]`, `ci[].runs` | CodeQL or Semgrep in a workflow |
| DOP16 | `config.hardcoded[]` | hint: no literal hosts, ports or connection strings outside config and tests |
| DOP18 | `ci[].environments[]` | a production environment in a deploy job (its reviewers need `gh`) |
| DOP19 | `migrations` | hint: a migrations folder or tool (migrate-mongo, Mongock) |
| DOP20 | `iac[]`, `ci[].runs` | IaC files exist and a workflow validates them |
| DOP21 | `mongo.uris[]`, `mongo.options` | hint: no credentials in a literal URI; `tls` or `mongodb+srv` |
| DOP23 | `mongo.indexes[]` | hint: `createIndex` or schema index declarations |
| DOP24 | `mongo.options`, `mongo.transactions` | hint: write concern and transaction use |
| DOP27 | `ci[].uses[]`, `ci[].runs` | a ZAP step |
| DOP28 | `health[]` | a `/health`, `/healthz`, `/ready` or `/livez` route |
| DOP29 | `logging` | hint: a structured logger (pino, winston, structlog, zap) |
| DOP32 | `ci[].runs`, `load_tests[]` | k6, Gatling or Locust scripts and a step that runs them |

Checks not in this table (DOP17, DOP22, DOP25, DOP26, DOP30, DOP31) are `expert`: always open, sent to their owner.
