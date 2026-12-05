# PROC-ROADMAP · In what order do we do the work to go live, and what do we skip for now?

- **Area**: process
- **Owner**: release
- **Related checks**: launch gate DOP12, DOP22, DOP26, DOP28, DOP31, DOP36; first month DOP01, DOP02, DOP06, DOP07, DOP08, DOP11, DOP13, DOP16, DOP18, DOP19, DOP21, DOP24, DOP29, DOP33, DOP34; first quarter and later DOP14, DOP17, DOP20, DOP25, DOP27, DOP30, DOP32
- **Last checked**: 2026-12-04

## Short answer
Go live with the few things that cannot be fixed afterwards: no secrets in the repo, every route
authenticated, backups off the host with one restore done, TLS, an outside health probe that pages a person,
a one-command deploy and rollback, and a budget alert. Everything else is sequenced by risk: CI, dependency
scanning and branch protection in the first month; staging, infrastructure as code and SLOs in the first
quarter, once there is traffic to measure. Skip Kubernetes, multi-region, service meshes and platform teams
on purpose, with a written trigger to revisit each. The tier sets how much of the list is done before launch.

**The launch gate is step 1.** Each of its items guards against one of five risks: data lost or leaked,
an account or the service taken over, an outage nobody notices, an outage nobody can recover from, or a
bill with no ceiling (a leaked key mining on the account). A check listed under a later step joins the gate
when this repo's finding carries one of those risks (an example signing secret the service accepts is an
account takeover, whatever step lists DOP34). At tier 2 and 3 the profile table below adds whole steps
before launch: those are required too, listed after the gate. For a service already in production the
same order reads as "close first", then the first month and quarter from today.

## The ladder
Each step is a bundle of work; a team does them in order and stops at the step its tier needs.

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · Go live safely (the launch gate) | Secrets out of the repo and history (DOP12); authentication and authorization on every route (DOP26); automatic backups off the host plus one restore (DOP22); TLS at the edge; health route (`/readyz` or `/healthz`) probed from outside, alert to a phone (DOP28, DOP36); with real data, the database apart from the app host and managed ([DATA-HOSTING](DATA-HOSTING.md)); deploy and rollback as one command, written down, rollback without migrations (DOP31); MFA on every provider account and a second way into each (a second person, or sealed recovery codes); with personal data, the privacy basics ([SEC-BASELINES](SEC-BASELINES.md)); the main user journeys tested end to end on the production setup; one budget alert ([COST-FINOPS](COST-FINOPS.md)) | Every tier, before real users or real data | Free to tens: an uptime monitor free tier, object storage for backups | One developer | 2-5 days |
| 2 · First month | CI on every pull request with tests and lockfiles (DOP01, DOP02, DOP07); a recorded go for each production change (DOP18: an issue or deployment record, or environment reviewers where the plan has them); integration tests against the real database version (DOP08); dependency scanning and update bot (DOP13); branch protection with review (DOP06); config from the environment, refusing unsafe values (DOP16, DOP34); migrations versioned (DOP19); request ids and no secrets in logs (DOP29); unprivileged, supervised process (DOP11); rate limits before credential checks (DOP33) | Tier 1: real users, `99%` | CI minutes on the code host's free or team plan | The developers; a reviewer for each change | 2-4 weeks alongside product work |
| 3 · First quarter | Staging running the same artifact and infrastructure code (DOP17); infrastructure as code with locked state (DOP20); identifiable artifacts (DOP14); structured, bounded logs (DOP35); SLIs measured, then SLOs (DOP30); a load test stating capacity (DOP32); on-call rotation and blameless reviews ([PROC-TEAM](PROC-TEAM.md)); monthly cost review | Tier 2 or a tier 1 that is growing | Staging on demand; observability volume grows | Developers, or the first ops hire | A quarter |
| 4 · Growth hardening | No single point of failure that matters (redundant app instances, a database standby); production approvals enforced by the platform; burn-rate alerts; capacity for 10x tested; commitments on steady compute | Tier 2, `99.9%` | Roughly doubles the always-on footprint | An ops or platform owner | A quarter or two |
| 5 · Audited operations | Separation of duties with evidence; tested recovery objectives on a schedule; dynamic scans in staging (DOP27); field-level protection where needed (DOP25); vendor and change records for the frame (DORA, SOC 2, PCI DSS) | Tier 3 | Audit, tooling and people | A security and compliance owner beside ops | Quarters |

## Default by profile
| Profile | Before launch | First month | First quarter |
|---|---|---|---|
| Tier 0 · prototype | Step 1, plus CI on every push ([CD-PIPELINE](CD-PIPELINE.md)) | other Step 2 items as they hurt | Revisit when the first paying user arrives |
| Tier 1 · first customers | Step 1 | Step 2 | Step 3 items for the parts that broke |
| Tier 2 · growth | Steps 1-2 | Step 3 | Step 4 |
| Tier 3 · enterprise or regulated | Steps 1-3, step 4 redundancy when the promise is `99.9%` or more (see below), and the step 5 items the frame demands before go-live (SEC-BASELINES names them per frame) | The rest of step 4 | Step 5 complete, audited |
| `deadline` days | Step 1 only; write the step 2 list as issues on launch day | Step 2 | As tier |
| `data` `sensitive` | Step 1 plus encryption at rest and access logging, at least tier 1 | Step 2 | As tier |
| `ops` 0 | Step 1 on managed services ([COST-TCO](COST-TCO.md) step 1) | Step 2 | Step 3 with managed observability |

Downtime that the promise allows, per 30-day month (arithmetic): `99%` 7 h 12 min, `99.9%` 43 min,
`99.95%` 22 min. Use these figures everywhere (the report template does). A promise at or above `99.9%` around the clock cannot rely on a person
waking up and fixing it by hand: it needs redundancy that heals without a human (managed HA, two instances
behind a health-checked load balancer) plus a business-hours response promise, or a staffed rotation
([PROC-TEAM](PROC-TEAM.md)). That is why steps 3-4 come before such a promise, not after.

## Move up when
- **1 to 2**: the first real user or the first personal data; or a second developer commits.
- **2 to 3**: deploys collide or break each other; an incident took more than a day to recover; a customer
  asks about uptime; traffic is steady enough to measure (the SRE workbook advises a few SLIs, five or fewer,
  with targets from measured performance).
- **3 to 4**: a contract states `99.9%`; one machine or one zone failing would breach it; p99 latency or
  errors break the SLO for two weeks.
- **4 to 5**: `regulated` changes from `no`; an enterprise customer's security review asks for evidence;
  `99.95%+` is a contract term.

## Do not adopt when
Skip these on purpose and write the revisit trigger in the decision log:

| Skip | Until | Instead |
|---|---|---|
| Kubernetes | Several services and a team that already runs it, or a platform team ([PROC-TEAM](PROC-TEAM.md) step 4) | A PaaS or managed container service ([RUN-WHERE](RUN-WHERE.md)), or one VM with systemd or Docker if [RUN-WHERE](RUN-WHERE.md) chose a VM |
| Multi-region | A contract term, a residency rule or a measured regional outage cost above the second region's cost | One region, multi-zone database standby at step 4, tested restore to another region |
| Microservices | Teams block each other on one codebase | A modular monolith with clear module owners |
| Service mesh | Many services with mutual TLS and traffic policy needs that a load balancer cannot meet | TLS at the edge, private network between hosts |
| SLO burn-rate alerts | Real, steady traffic | An outside probe and error-rate alert |
| Commitments and FinOps tooling | Steady usage for three months; budget above 10k | Budget alert, tags, rightsizing |
| Dynamic security scans, chaos tests | Tier 3, or staging and an API spec exist (DOP10, DOP17) | Dependency and static scans in CI |
| A staging environment kept always on | Paid traffic and parallel work | Staging created on demand from the same code |

## Minimum good setup
The go-live list as a pull request template or launch issue, checked before the DNS points at production
(adapted from the Google SRE launch checklist, trimmed for small teams):

```markdown
### Launch checklist
- [ ] gitleaks clean on the full history; `.env*` git-ignored (DOP12)
- [ ] every route authenticated and authorized; tests prove it (DOP26)
- [ ] backup runs automatically to storage off the host; one restore done on <date>, took <minutes> (DOP22)
- [ ] TLS on the public edge; HTTP redirects to HTTPS
- [ ] /readyz (or /healthz) fails when the database is down; an outside probe pages <person> (DOP28, DOP36)
- [ ] deploy and rollback: one command each, written in docs/runbooks/; rollback never runs migrations (DOP31)
- [ ] MFA on the code host, cloud, database, DNS and email provider accounts; a second way into each
- [ ] personal data: processor agreements signed, privacy notice live, erasure covers backups, breach steps written
- [ ] the main user journeys (sign-up, log-in, the core action, password reset email) pass on production
- [ ] budget alert at 80% forecast to <person>
- [ ] what happens if the machine dies: <rebuild steps and time>
- [ ] known gaps filed as issues with the tier that requires them
```

Sequence rule for everything after launch: order by (chance of the failure) x (cost of the failure) /
(effort to prevent it), and finish each item to good enough before the next. Write what was skipped and its
trigger in `docs/decisions/` so the next review starts from it.

### Replacing a live system
When the new service takes over from one that runs today, the launch is a cutover, not a first deploy:

- **Move traffic in steps** (a route, a tenant or a percentage at a time) through the edge or a feature flag,
  with the old path still able to take it back.
- **One owner per piece of data** at each step. Writes that both systems make (orders, payments, accounts)
  get an idempotency key, so a retry or a switch back cannot repeat or lose one.
- **Reconcile** counts and totals between old and new daily until the old one is off; a mismatch stops the
  next step.
- **The way back** is written and rehearsed before each step: what is switched, what data flows back.
- The old system is turned off only after a full billing or reporting cycle on the new one.

Dangerous defaults: launching with a debug mode or default admin credentials; backups on the same disk as
the database; an alert that emails a shared inbox; "we will add auth after launch".

## Automate
- **Step 1**: the backup and its schedule; the deploy and rollback script; the uptime probe.
- **Step 2**: CI, dependency updates and scans, branch protection, migrations in the deploy.
- **Step 3**: infrastructure as code; staging created by the pipeline; SLI dashboards; a scheduled restore test.
- **Step 4-5**: progressive delivery; evidence collection for audits from the code host and the pipeline.
- **Leave manual on purpose**: the go/no-go for launch, the first restore (a person must see it work),
  and the decision to skip an item, which a person signs in the decision log.

## Where to look
- **In the repo**: what step the project is on, from the checklist facts: `.github/workflows/`,
  `.gitlab-ci.yml`, lockfiles, `renovate.json`, `.github/dependabot.yml`, `Dockerfile`, systemd units,
  `ecosystem.config.*`, `*.tf`, `migrations/`, `docs/runbooks/`, `docs/decisions/`, `adr/`, health routes,
  `.github/ISSUE_TEMPLATE/launch*`, `LAUNCH.md`, `.env.example`.
- **Outside the repo** (read-only): `gh api repos/{owner}/{repo}/rulesets`; `gh issue list --label launch`;
  the uptime monitor's check list; the backup bucket's newest object date; the provider's budget list
  ([COST-FINOPS](COST-FINOPS.md)); DNS records for the production name (`dig +short`).

## Operate it
| Failure | How it shows up | First response |
|---|---|---|
| Launch slips on "nice to have" work | Step 3 items block go-live at tier 0-1 | Move them to issues with their trigger; launch on step 1 |
| A skipped item becomes the incident | The postmortem names a known gap | Do the item now; check the other skipped items' triggers |
| The list rots after launch | Gaps filed, never done | Review the decision log monthly; the tier decides what is due |
| The tier changed silently | A new customer contract, new data class | Re-read the profile; the lead restates the tier and the missing steps |

## Cost levers
- **Order is the lever**: step 1 costs days and removes the failures that end small companies (leaked keys,
  lost data, unauthenticated APIs). Heavier steps before their trigger spend money on risks the team does
  not yet have.
- **Staging on demand** and **managed services** keep steps 2-3 cheap for a small team.
- **Redundancy at step 4** roughly doubles always-on cost: buy it when the promise needs it.

## Sources
- [Launch Coordination Checklist](https://sre.google/sre-book/launch-checklist/) · Google SRE book · launch questions on capacity, failure, monitoring, security, rollout (read 2026-12-04)
- [Implementing SLOs](https://sre.google/workbook/implementing-slos/) · Google SRE workbook · start with a few SLIs and measured targets (read 2026-12-04)
- [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) · Google SRE book · four golden signals, actionable pages (read 2026-12-04)
- [DORA capabilities](https://dora.dev/capabilities/) · DORA · continuous integration, deployment automation, small batches, database change management (read 2026-12-04)
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics-four-keys/) · DORA · measuring the effect of the work (read 2026-12-04)
- [Streamlining change approval](https://dora.dev/capabilities/streamlining-change-approval/) · DORA · peer review as change control (read 2026-12-04)
- [The Twelve-Factor App](https://12factor.net/) · 12factor.net · config in the environment, disposability, dev/prod parity (read 2026-12-04)
- [Key concepts](https://teamtopologies.com/key-concepts) · Team Topologies · thinnest viable platform (read 2026-12-04)
- [Cost Optimization design principles](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/principles) · Microsoft · not every environment needs to mirror production; on-demand preproduction (read 2026-12-04)
