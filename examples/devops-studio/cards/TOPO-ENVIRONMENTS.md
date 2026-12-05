# TOPO-ENVIRONMENTS · Which environments do we need besides production?

- **Area**: topology
- **Owner**: release
- **Related checks**: DOP17, DOP18, DOP16, DOP20, DOP27, DOP32
- **Last checked**: 2026-12-04

## Short answer
Start with two: local development and production, both built from the same artifact and the same backing
services (same database engine and version). Add a staging environment as soon as there are real users:
it runs the same artifact and infrastructure code as production on synthetic data, and it can be created on
demand and destroyed after the test (DOP17). Preview environments per pull request pay off when several
people review UI changes or the product owner must see a change before merge. Production data never goes to
non-production as is; pseudonymised data is still personal data under GDPR. Production lives apart: at tier 1
in its own project or account on a hyperscaler, or its own app or team on a PaaS; at tier 2 in separate
accounts with separate credentials ([SEC-ACCESS](SEC-ACCESS.md)).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · dev + prod | Local dev with the same backing services (Docker Compose, devcontainer); CI tests against a real database container; one production | tier 0, solo | 0 extra | one developer | hours |
| 2 · on-demand staging | Staging created from the same infrastructure code or config scripts ([IAC-TOOLS](IAC-TOOLS.md)) and artifact when needed (before a release, a migration, a load test) and destroyed after; synthetic seed data | tier 1, real users, schema changes | 0-50 (pay while it runs) | IaC or a scripted environment | days |
| 3 · permanent staging | Always-on staging, deploys of `main` land there first, smoke and e2e tests and a DAST scan (DOP27) run there; separate account/project and secrets | tier 2, several developers, `99.9%` | 20-60% of production (illustrative) | release owner | 1-2 weeks |
| 4 · preview per pull request | Ephemeral environment per PR, destroyed on merge or close: Vercel/Netlify previews, Render preview environments, Heroku review apps, GitLab review apps, Argo CD ApplicationSet / Kubernetes namespaces per PR; database branching (Neon, PlanetScale, Supabase branching) or a seeded database | many PRs that need visual or product review, frontends, tier 2+ | per PR-hour, capped by expiry | CI and IaC skills | 1-3 weeks |
| 5 · governed environment chain | dev → test → staging/pre-prod → production with promotion of one artifact, approvals and separation of duties, masked data under a documented process, production-scale performance environment on demand | tier 3, regulated (DORA, PCI DSS, SOC 2), several teams | significant | platform and security teams | months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | A staging nobody uses drifts; parity of local services matters more |
| Tier 1 · first customers | 2, production in its own project/account (or PaaS app/team) | Test migrations and releases on a real copy of the infrastructure without paying for it all month |
| Tier 2 · growth | 3, plus 4 for frontend-heavy teams | Several people deploying need a shared place where `main` is proven before production |
| Tier 3 · enterprise or regulated | 5 | Change control and segregation are audited (DOP18); performance tests need production scale |
| Static site or frontend only | 4 alone | Previews are cheap on the hosting platforms and replace staging |
| Sensitive or personal data | any step, never real data outside production | Copies multiply breach scope and legal duties |
| Small budget, `ops: 0` | 2 on a PaaS | Pay per hour of staging instead of a second permanent stack |

## Move up when
- **A release broke production in a way an identical environment would have caught** (migration,
  config, infrastructure change) → step 2 at once.
- **More than ~3 developers merge to `main` daily, or deploys wait on each other** → permanent staging
  (step 3) fed by `main`, previews for branches (step 4).
- **Reviewers ask for screenshots or a call to see a change** more than a few times a week → step 4.
- **An auditor, customer security questionnaire or regulation asks for separated environments and
  approvals** → separate accounts/projects (AWS SEC01-BP01 risk: high) and step 5.
- **A load test is needed** ([TOPO-SCALING](TOPO-SCALING.md)) → create a production-sized environment for the test only.

## Do not adopt when
- **Staging that is not production-shaped** (different database engine, version, proxy, size class or
  IaC): it measures a system you do not run. Fix parity before adding environments.
- **A permanent staging for a solo project**: it costs every month and drifts; create it on demand.
- **Copying the production database to staging "just for testing"**: real personal data in a weaker
  environment. Use synthetic seed data; if production-like data is truly needed, a documented
  de-identification process with the data owner's approval (NIST cautions about the inherent limits of
  traditional de-identification).
- **Previews that reach production services** (the live database, real payment keys, real email): a
  preview must use test keys and its own data.
- **Previews without expiry**: forgotten environments become the largest non-production cost.
- **Public preview URLs on unreleased or internal features**: protect them (platform auth, password, SSO).

## Minimum good setup
**Every step**
- One artifact built once and promoted (same image digest or commit) through every environment.
- Configuration only from the environment (DOP16); every variable in `.env.example`; the service refuses to
  start with example values (DOP34).
- Same engine and major version of every backing service everywhere (12-factor dev/prod parity); a CI
  service container for the database (DOP08).
- Secrets per environment, never shared between staging and production; separate credentials for every
  third party, in test mode outside production.

**Staging (steps 2-3)**
- Same IaC modules as production with variables for size; separate state per environment (DOP20).
- Production apart, so a staging credential cannot touch it: tier 1, a separate project or account on a
  hyperscaler, or a separate app or team on a PaaS; tier 2+, separate accounts with separate credentials.
- Synthetic seed data from a script in the repo (`db/seed`, factories); seed users with obviously fake
  identities; email to a sink (Mailpit, a test inbox), payments in sandbox mode.
- `robots.txt` disallow and authentication in front of non-production URLs.

**Previews (step 4)** — GitLab review apps example (`.gitlab-ci.yml`)
```yaml
deploy_review:
  stage: deploy
  script: ./deploy/preview.sh "$CI_COMMIT_REF_SLUG"
  environment:
    name: review/$CI_COMMIT_REF_SLUG
    url: https://$CI_COMMIT_REF_SLUG.preview.example.com
    on_stop: stop_review
    auto_stop_in: 3 days
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
stop_review:
  stage: deploy
  script: ./deploy/preview-destroy.sh "$CI_COMMIT_REF_SLUG"
  environment:
    name: review/$CI_COMMIT_REF_SLUG
    action: stop
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      when: manual
```
On Render, `previews.generation`, `previews.expireAfterDays` and smaller `previews.plan` in `render.yaml`
keep the cost down; preview datastores start empty, so seed them (`initialDeployHook`). On Vercel, Standard
Protection (all plans) protects every deployment except production domains.

**Production gate (with DOP18)**
- GitHub environments: required reviewers (up to 6, one approval), prevent self-review, deployment branch
  rules. Required reviewers on private repositories need GitHub Enterprise (Free, Pro and Team: public
  repositories only); Team and Pro get environments, branch rules and secrets on private repositories.
  Below that, the manual form is a recorded go (a PR comment or an issue) before the production deploy.

**Data in non-production**
| Need | Use | Note |
|---|---|---|
| Functional tests, demos, previews | synthetic data from seed scripts and factories | default |
| Bug reproduction | a hand-built minimal record set | do not pull the customer's record |
| Performance tests | generated data at production volume and distribution | volume matters more than realism |
| Data-dependent analytics or migration rehearsal | de-identified extract under a documented process, in an environment with production-grade controls | pseudonymised data remains personal data (EDPB 01/2025); PCI DSS forbids live card numbers outside production (to verify against the standard's text) |

## Automate
- Step 2: `make staging-up` / `staging-down` (or a manual workflow) from the same infrastructure code or scripts; a scheduled job that
  destroys staging older than N days.
- Step 3: deploy of `main` to staging, smoke tests, DAST (DOP27); non-production stopped outside working
  hours.
- Step 4: create on PR open, update on push, destroy on merge/close, expiry for idle previews, the URL posted
  on the PR.
- Leave manual: the promotion to production at tier 2+ (a recorded go, DOP18) and any approval to use
  de-identified production data.

## Where to look
- **In the repo**: `.env.example`, `.env.staging*`, `config/{development,staging,production}.*`;
  `docker-compose*.yml`, `.devcontainer/`; workflows with `environment:` (`.github/workflows/*.yml`),
  `.gitlab-ci.yml` `environment:` / `review/`, `render.yaml` `previews`, `vercel.json`, `netlify.toml`
  (`[context.deploy-preview]`), `fly.toml` per app name; IaC folders per environment (`envs/`, `environments/`,
  `infra/staging`, `*.tfvars`, Terragrunt `live/`), Kubernetes overlays (`overlays/staging`), Helm
  `values-*.yaml`, Argo CD `ApplicationSet` with a pull-request generator; seed scripts (`seed*`, `factories/`,
  `fixtures/`); database dump/restore scripts that point at production (red flag).
- **Outside the repo** (read-only): `gh api repos/{owner}/{repo}/environments` (protection rules);
  `aws organizations list-accounts`, `gcloud projects list`, `az account list`; the hosting platform's list of
  preview deployments and their age; cost explorer grouped by environment tag.

## Operate it
- **Staging drift**: staging passes, production fails; diff the IaC state and runtime config; rebuild
  staging from code instead of patching.
- **Staging down blocks releases**: if staging is on demand, recreate it; keep its creation time measured.
- **Forgotten previews or staging bills**: list environments by age; expire them; tag everything with
  `env` and owner.
- **Real data found in non-production**: treat as a data incident: remove, check access logs, decide on
  notification with the data owner (GDPR breach rules where personal data is involved).
- **A preview or staging hit a production service**: rotate the credential, separate the secret per
  environment.

## Cost levers
- On-demand staging instead of permanent: pay only while it runs; Render bills previews by the second.
- Smaller instance sizes and single instances in non-production (keep the same engine and version).
- Stop non-production outside business hours: the AWS Instance Scheduler page cites up to 70% savings
  for instances needed only in business hours (168 to 50 hours a week).
- Expire previews after a few idle days; share one database server across previews with one database per
  preview, or use branching.
- Production-scale environments only for the hours of a load test.

## Sources
- [Dev/prod parity](https://12factor.net/dev-prod-parity) · The Twelve-Factor App · time, personnel and tools gaps; same backing services everywhere (read 2026-12-04)
- [SEC01-BP01 Separate workloads using accounts](https://docs.aws.amazon.com/wellarchitected/latest/framework/sec01-bp01.html) · AWS Well-Architected · separate dev/staging/prod accounts, risk high (read 2026-12-04)
- [REL07-BP04 Load test your workload](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07-bp04.html) · AWS Well-Architected · production-like test environments on demand (read 2026-12-04)
- [Instance Scheduler on AWS](https://docs.aws.amazon.com/solutions/latest/instance-scheduler-on-aws/solution-overview.html) · AWS · stop non-production off hours, up to 70% savings example (read 2026-12-04)
- [Managing environments for deployment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) · GitHub · environments on private repos for Team and Pro, prevent self-review, branch rules (read 2026-12-04)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · GitHub · required reviewers and wait timers public-only on Free, Pro and Team (read 2026-12-04)
- [Review apps](https://docs.gitlab.com/ci/review_apps/) · GitLab · environment per merge request, on_stop, auto_stop_in (read 2026-12-04)
- [Preview environments](https://render.com/docs/preview-environments) · Render · previews in render.yaml, expiry, empty datastores, billing, Pro plan (read 2026-12-04)
- [Deployment Protection](https://vercel.com/docs/deployment-protection) · Vercel · Standard Protection on all plans, password protection pricing (read 2026-12-04)
- [EDPB adopts pseudonymisation guidelines](https://edpb.europa.eu/news/news/2025/edpb-adopts-pseudonymisation-guidelines-and-paves-way-improve-cooperation_en) · European Data Protection Board · pseudonymised data remains personal data (read 2026-12-04)
- [NIST publishes SP 800-188](https://csrc.nist.gov/news/2023/nist-publishes-sp-800-188) · NIST · de-identification guidance and the limits of traditional approaches (read 2026-12-04)
