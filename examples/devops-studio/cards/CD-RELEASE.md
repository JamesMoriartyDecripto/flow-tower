# CD-RELEASE · How do we deploy, and how do we take a bad deploy back?

- **Area**: delivery
- **Owner**: release
- **Related checks**: DOP14, DOP17, DOP18, DOP31
- **Last checked**: 2026-12-04

## Short answer
Start with one scripted deploy that anyone on the team can run from a written runbook, that records what
went out (tag and revision) and whose rollback is "deploy the previous tag". Move it into CI (deploy on
merge to main, or on a tag) as soon as the deploy is boring, with a production environment that needs a
second person's go when the tier asks for it. Progressive delivery (canary, blue/green) is worth it only
with real traffic and per-version metrics; feature flags separate "deployed" from "released" at any tier.
What changes the answer: `availability` (99.9% and up wants zero-downtime deploys), `regulated` (a recorded
approval for every production change), and `ops` (with nobody on call, deploy in working hours only).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Manual deploy from a runbook: a script (`deploy.sh <tag>`) run by a person, the go recorded (PR comment, ticket) | prototype, or first customers before CI deploys are trusted | 0 | one developer; the platform CLI on a PaaS, shell and SSH through a tunnel or VPN on a VM | hours |
| 2 | CD on merge or on tag: CI deploys to staging, then production behind an environment with required reviewers; restart in place or rolling | real customers, deploys at least weekly | 0 on public repos; environment reviewers on private repos need a paid plan (GitHub Enterprise; GitLab Premium protected environments) | the same | a day or two |
| 3 | Zero-downtime: rolling with health checks and connection draining (Kubernetes Deployment, ECS, Cloud Run revisions, two VMs behind a load balancer), or blue/green | `availability` 99.9%+, or deploys during traffic hours | a second instance or environment during the deploy | someone who knows the platform | days |
| 4 | Feature flags (OpenFeature API; flagd, Unleash, Flipt self-hosted; LaunchDarkly and similar managed) | unfinished work must merge daily, or risky changes need a kill switch | 0 self-hosted to per-seat or per-usage managed (to verify per vendor) | discipline to remove flags | days |
| 5 | Canary with automated analysis (Argo Rollouts, Flagger, cloud-native traffic splitting) | `load` medium or more, SLOs measured per version, several deploys a day | metrics stack plus controller | a platform engineer | weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 (or 2 if the platform deploys on push, e.g. a PaaS) | Shipping matters; write the three lines of runbook anyway |
| Tier 1 · first customers | 2 to staging, 1 or 2 to production; tag every deploy; on a private repo below GitHub Enterprise, the production go is recorded in the PR or an issue | Recover in hours: you must know what is running and how to go back |
| Tier 2 · growth | 2 + 3; 4 for risky changes | Repeatable deploys; no downtime per deploy |
| Tier 3 · enterprise or regulated | 2 with required reviewers who are not the author, deploy history kept, change records; 3 | Separation of duties and an audit trail (EU DORA Art. 9, which binds the financial entity and reaches its ICT providers through Art. 30 contract terms; SOC 2 CC8.1, PCI DSS change control) |
| No ops people, nobody on call | deploy only in working hours, never on Friday afternoon | Someone must be awake to roll back |
| Solo developer, regulated customer | 1 or 2 with a recorded go and a time-boxed self-review checklist; say the gap | A second person is impossible; the record is not |

Release trains (a fixed date bundles many changes) fit mobile apps, on-premise software and customers who
contract for release windows. For a web app or API, continuous release of small changes is the default:
DORA's continuous delivery capability asks whether you can deploy "at any time, on demand", in working
hours, with no code freezes, and warns that running the old process more often is not the same thing.

## Move up when
- **The deploy takes a person more than about 15 minutes or has failed twice from a missed step** → step 2.
- **A deploy causes user-visible errors or a downtime window** and `availability` is 99.9%+ → step 3.
- **Branches live more than a day because features are unfinished** (DORA: merge to trunk at least daily,
  three or fewer active branches) → step 4, release flags.
- **Change fail rate above about 15% over a quarter** (illustrative threshold), or incidents traced to
  deploys that only show under real traffic → step 5, and smaller changes first.
- **A customer contract or regulator asks for approval evidence** → step 2 with required reviewers, or a
  ticket-linked manual go, before anything else.

## Do not adopt when
- **Canary with low traffic**: below roughly a few requests per second the canary sees too few requests for a
  signal (Google SRE: a handful of queries is not a useful signal). Use a staging soak plus flags.
- **Blue/green with a shared database and non-backward-compatible migrations**: switching back breaks. Do
  expand and contract first ([CD-DBMIGRATIONS](CD-DBMIGRATIONS.md)).
- **A flag platform for two flags**: an environment variable or a config row is enough until flags need
  per-user targeting or a non-developer flips them.
- **Required reviewers who rubber-stamp**: if the approver cannot see the diff and the checks, it is theatre.
  Show the change list and the staging result in the approval request.
- **Release trains to reduce risk** in a web service: batching raises the size of each change; fix the
  pipeline instead.

## Minimum good setup
Runbook (`docs/runbooks/deploy.md`, or the `ops` repo), at step 1 and kept at every step:
1. Preconditions: CI green on the commit, migrations reviewed ([CD-DBMIGRATIONS](CD-DBMIGRATIONS.md)), go recorded (who, when, link).
2. `./migrate.sh v2026.12.04-1` (expand-only migrations, after a backup or snapshot), then
   `./deploy.sh v2026.12.04-1`: tags, deploys that exact tag, waits for health, prints the running revision.
   Migrations and seeds are their own step, never part of starting the app or of `deploy.sh`.
3. Verify: the health route reports the new revision (DOP14); error rate and latency for 15 minutes.
4. Rollback: on a platform that keeps past deploys (most PaaS, ECS task definitions, Kubernetes
   ReplicaSets), roll back to the previous deploy itself, which reuses its exact bytes; otherwise
   `./deploy.sh <previous tag>`, which rebuilds unless the artifact is an image or tarball kept by tag
   (CD-ARTIFACT). Either way it runs no migration and no seed: the previous code works on the
   new schema because migrations are backward compatible. A migration that broke data is a restore, a
   separate decision ([CD-DBMIGRATIONS](CD-DBMIGRATIONS.md)).

GitHub Actions at step 2:

```yaml
# .github/workflows/deploy.yml
on:
  push: { tags: ['v*'] }            # or: push to main
permissions: { contents: read }
concurrency: { group: deploy-production, cancel-in-progress: false }   # never cancel a running deploy
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production          # required reviewers, prevent self-review, branch/tag rule: v*
    permissions: { contents: read, id-token: write }   # OIDC where the target supports it; else a deploy-scoped token from the environment's secrets
    steps:
      - uses: actions/checkout@<sha> # vX.Y.Z
      - run: ./deploy.sh "${GITHUB_REF_NAME}"
```

GitLab equivalent: a `deploy_production` job with `environment: production`, `resource_group: production`
(one deploy at a time), the environment protected with approval rules (Premium); by default the pipeline
triggerer cannot approve their own deployment.

Rolling on Kubernetes: Deployment defaults are `maxSurge: 25%`, `maxUnavailable: 25%`; set readiness probes,
`terminationGracePeriodSeconds` longer than the drain time (DOP38), and know that `progressDeadlineSeconds`
(600 s) marks a stuck rollout but does not roll back; `kubectl rollout undo deployment/<name>` does.

Long-lived connections (websockets, server-sent events, streaming): a deploy cuts them. Stop sending new
connections to the old instance first (readiness `/readyz` fails, or the load balancer deregisters it), wait a
drain time longer than the proxy's idle timeout, and make clients reconnect with backoff and jitter so the
new instances do not take every reconnect at once (engineering judgement).

Feature flags: evaluate through the OpenFeature SDK so the vendor can change; every release flag gets an owner
and an expiry date, and a test that fails after it (Pete Hodgson's "time bomb").

Dangerous defaults: deploying `latest` or a branch instead of a tag; a deploy job that also runs on pull
requests; secrets for production available to every environment.

## Automate
- Step 1: the deploy script itself (tag, deploy, health wait, print revision). Never a sequence typed by hand.
- Step 2: staging deploy on every merge; production on tag or after approval; post the deployed revision to
  the team channel.
- DORA metrics from data you already have: deploys (environment deployments API or deploy tags), lead time
  (commit time to deploy), change fail rate and rework rate (deploys followed by a rollback or hotfix, label
  them), failed deployment recovery time (incident open to close). A spreadsheet per month is enough at tier 1.
- Leave manual on purpose: the production go at tier 3, rollbacks that cross a migration, flag removal.

## Where to look
- **In the repo**: `deploy.sh`, `scripts/deploy*`, `Makefile` deploy targets, `docs/runbooks/**`,
  `RUNBOOK*.md`, `.github/workflows/*deploy*.yml` (`environment:`, `concurrency:`), `.gitlab-ci.yml`
  (`environment:`, `resource_group:`, `when: manual`), `fly.toml`, `render.yaml`, `app.yaml`, `Procfile`,
  `k8s/**/deployment.yaml` (`strategy:`), `rollout.yaml` (Argo Rollouts), `kustomization.yaml`,
  `Chart.yaml`, `appspec.yml` (CodeDeploy), flag config (`flagd.json`, `flags.yaml`), OpenFeature SDK imports.
- **Outside the repo** (read-only): `gh api repos/{o}/{r}/environments` (protection rules, reviewers),
  `gh api repos/{o}/{r}/deployments`, `git tag --sort=-creatordate | head`, `kubectl rollout history`,
  `glab api projects/:id/protected_environments`, the health route's revision field.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Bad deploy | Error rate or latency up right after the revision changes | Roll back first (previous tag, `rollout undo`, flip the flag), investigate after |
| Half-done deploy | Mixed revisions, health flapping | Re-run the same tag; never start a second deploy over it (concurrency group) |
| Rollback blocked by a migration | Old code fails on the new schema | Roll forward with a fix; restore only for data loss ([CD-DBMIGRATIONS](CD-DBMIGRATIONS.md)) |
| Approval nobody gives | Deploy waits for hours | Name a backup reviewer; GitHub environments accept up to six users or teams |
| Stale flags | Code paths nobody tests | Expiry tests; remove the flag in the next sprint |

## Cost levers
- The deploy itself is cheap; the cost is people's time and incidents. Automate the steps that fail.
- Blue/green doubles capacity only during the switch if the idle side is scaled down afterwards.
- Managed flag platforms bill per seat or per evaluation context (to verify per vendor); self-hosted flagd or
  Unleash is enough for most tier 1-2 teams.
- Canary tooling needs per-version metrics: do not buy it before the metrics exist.

## Sources
- [DORA, Reg. (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EUR-Lex · Art. 9 binds financial entities; Art. 28(1)(a) and Art. 30(2) carry the duties to ICT providers by contract; read on an unofficial reproduction (digital-operational-resilience-act.com) because EUR-Lex refused automated access (read 2026-12-05)
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics/) · DORA · the five metrics: change lead time, deployment frequency, failed deployment recovery time, change fail rate, deployment rework rate (read 2026-12-04)
- [Continuous delivery](https://dora.dev/capabilities/continuous-delivery/) · DORA · deploy on demand in working hours, pitfalls (read 2026-12-04)
- [Trunk-based development](https://dora.dev/capabilities/trunk-based-development/) · DORA · branch thresholds (read 2026-12-04)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · GitHub · required reviewers (up to six), plan availability (read 2026-12-04)
- [Deployment approvals](https://docs.gitlab.com/ci/environments/deployment_approvals/) · GitLab · Premium/Ultimate, self-approval off by default (read 2026-12-04)
- [Canarying releases](https://sre.google/workbook/canarying-releases/) · Google SRE Workbook · canary size, metrics, one canary at a time (read 2026-12-04)
- [BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html) · Martin Fowler · switch and rollback, separate schema changes (read 2026-12-04)
- [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html) · Pete Hodgson on martinfowler.com · toggle categories, carrying cost, expiry (read 2026-12-04)
- [OpenFeature introduction](https://openfeature.dev/docs/reference/intro) · OpenFeature (CNCF incubating) · vendor-neutral flag API, providers (read 2026-12-04)
- [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · Kubernetes · rolling update, rollout undo (read 2026-12-04)
- [Build, release, run](https://12factor.net/build-release-run) · The Twelve-Factor App · immutable releases with ids, rollback (read 2026-12-04)
