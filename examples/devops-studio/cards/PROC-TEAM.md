# PROC-TEAM · Who runs production, and how does that change as we grow?

- **Area**: process
- **Owner**: release
- **Related checks**: DOP06 (review by someone other than the author), DOP18 (a second person or a recorded go), DOP31 (runbooks), DOP36 (alerts have an owner and a channel)
- **Last checked**: 2026-12-04

## Short answer
The developers who build the service run it, from day one: every service and every alert has a named owner,
and every production change has a second pair of eyes recorded in the code host. Change management is peer
review plus automated checks, not a board. A real 24/7 on-call rotation needs at least 6 people per site, 8
when one site covers the nights alone (Google SRE); below that, promise business-hours response and best
effort outside it, and buy redundancy that heals without a human (managed HA, two instances behind a
health-checked load balancer). Hire the first ops person when production work takes more than half of someone's time
or the promise needs 24/7; build a platform team only when several product teams repeat the same work.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · Founder runs it | One owner; alerts to their phone; runbook in the repo; best-effort out of hours | `solo` or 1-3 developers, `availability` `best-effort` or `99%` | An uptime monitor and paging on free tiers | One developer; Linux basics only if it runs a host | A day |
| 2 · Developers on call | You build it, you run it: weekly rotation among developers, business-hours response, a written escalation; CODEOWNERS; peer review as change approval | 3-8 developers, `99%` to `99.9%` in business hours | A paging tool per seat (check current plans); on-call pay per local rules | All developers; one keeps the runbooks current | 1-2 weeks |
| 3 · First ops hire | A DevOps or SRE engineer owns the pipeline, infrastructure code, observability and the incident process; developers stay on call for their services | Production work takes more than half of one person's time, or several services, or `99.9%` around the clock | One salary; tooling grows with services | One experienced generalist (Linux, a cloud, IaC, CI); `99.9%` around the clock still needs self-healing redundancy plus a business-hours promise, or step 5 | A hiring cycle, then a quarter |
| 4 · Platform team | A small team ships a thinnest viable platform (golden paths for build, deploy, observe) as an internal product to several stream-aligned teams | 3+ product teams repeat the same infrastructure work; cognitive load slows them | Several salaries | Platform engineers and a product owner for the platform | Quarters; expect a J-curve dip |
| 5 · SRE and 24/7 rotations | Dedicated SRE with error budgets, follow-the-sun or two-site rotations, ops work capped at 50% | `99.95%+`, contractual penalties, `large` load | At least 6 people per site on two sites, or 8 on one site | SRE team with project time protected | Quarters to years |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | One owner who gets the alert is enough; write the runbook while it is small |
| Tier 1 · first customers | 1-2 | Recover in hours: someone named answers in business hours, everyone knows the runbook |
| Tier 2 · growth | 2-3 | Repeatable deploys and measured reliability need an owner for the pipeline and the incident process |
| Tier 3 · enterprise or regulated | 3-5 (5 for `99.95%+` around the clock) | Separation of duties, audited change and tested recovery need roles, not heroes |
| `ops` 0 | 1-2, managed services, no 24/7 promise | Nobody to staff nights; sell `99%` or business-hours support |
| `regulated` (DORA, SOC 2, PCI DSS) | Step 2 at least, with recorded peer approval | Auditors ask that the author is not the only approver; the code host records it |
| `availability` `99.9%+` around the clock without a staffed rotation (6 per site, 8 on one site) | Redundancy that heals without a human (managed HA, two instances behind a health-checked load balancer) plus a business-hours response promise; otherwise re-negotiate the promise | A rotation that small burns people out and still misses pages |

## Move up when
- **1 to 2**: a second developer joins, or customers pay. Add a rotation, CODEOWNERS and branch protection
  (DOP06); the runbook stops living in one head.
- **2 to 3**: measure for a month: production work (deploys, incidents, upgrades, tickets) above 50% of one
  person's time (the Google SRE cap on toil), more than two incidents per 12-hour shift, or the promise
  becomes 24/7. Hire one generalist; developers stay on call for their own code.
- **3 to 4**: three or more product teams copy the same pipeline and infrastructure code, lead time grows
  while each team's code does not, or teams wait on the ops person. Start a platform team with one golden
  path for the most common workflow.
- **4 to 5**: a contract carries uptime penalties or `99.95%+`; page load is steady at night. Staff two sites
  of at least 6 people each, or one site of 8.

## Do not adopt when
- **A separate ops team that receives handoffs from developers**: it slows delivery and removes the feedback
  from production. Keep ownership with the team that builds.
- **A change advisory board as the approval gate**: DORA found no evidence that external approval lowers
  change fail rates, and it produces larger, riskier releases. Use peer review recorded in the code host plus
  automated tests; keep a board, if any, for cross-team coordination.
- **A platform team for one product team**: a platform is a product with customers; with one customer it is
  overhead. Write shared scripts instead.
- **DORA metrics as targets or to rank teams**: DORA warns that targets get gamed. Use them per service, as a
  conversation.
- **A 24/7 rotation of two or three people**: it fails on the first holiday. Promise less, or buy it.

## Minimum good setup
1. **Ownership in the repo**: `.github/CODEOWNERS` (or `OWNERS`, a Backstage `catalog-info.yaml`) names the
   owner of each service and of the infrastructure code. Every alert routes to an owner and a channel (DOP36).
2. **Change approval = peer review**: branch protection requires checks and a review by someone other than the
   author (DOP06); production deploys need a recorded go (DOP18): at tier 1 a PR comment or issue (the DOP18
   manual form), unless the repo is public or on GitHub Enterprise, where environment required reviewers
   work on private repos (Free, Pro and Team: public repos only).
   Classify changes: low risk (code behind tests) goes through review; high risk (schema change, data
   migration, network or IAM change) adds a named second reviewer and a rollback plan in the pull request.
   Emergency changes follow the same path, faster, never around it.
3. **On-call rules written down** (a page in the repo):
   - Who is on call this week and how to escalate; acknowledge within 5 minutes for user-facing services,
     about 30 minutes for less time-critical ones (Google SRE typical values).
   - Shifts of at most 12 hours; at most two incidents per shift as the target; time off or pay after a night.
   - Every page is actionable; a page with no action becomes a ticket or is deleted.
4. **Incident habit**: a blameless review for every user-visible incident, with actions tracked as issues.
5. **DORA metrics as a guide**, per service, reviewed monthly by the team that owns it: change lead time,
   deployment frequency, failed deployment recovery time, change fail rate, deployment rework rate.
   Start from the code host and deploy log; do not build a custom pipeline to measure them.

```text
# .github/CODEOWNERS
*                @org/app-team
/infra/          @org/app-team @org/ops
/migrations/     @org/app-team @org/ops
```

Dangerous defaults: admins exempt from branch protection; alerts to a shared mailbox nobody owns; a single
person with production access and no second approver; on-call without an escalation path.

## Automate
- **Step 1-2**: branch protection and environments as code (the code host's API or Terraform provider);
  paging from the uptime monitor; deployment records from CI (tag per deploy) so DORA metrics come for free.
- **Step 3**: rotation schedules and escalation policies in the paging tool, as code where supported;
  incident channel creation; postmortem template.
- **Step 4-5**: golden paths (service templates, a deploy workflow reused by every repo); DORA dashboards from
  deployment and incident data; error budget policy enforcement in the deploy pipeline.
- **Leave manual on purpose**: the decision to declare an incident, high-risk change approval, and the
  postmortem conversation.

## Where to look
- **In the repo**: `.github/CODEOWNERS`, `CODEOWNERS`, `docs/CODEOWNERS`, `OWNERS`, `catalog-info.yaml`;
  `docs/runbooks/`, `runbooks/`, `RUNBOOK.md`, `ONCALL.md`, `docs/oncall*`; `postmortems/`, `incidents/`;
  workflows with `environment: production`; `*.tf` with `pagerduty_schedule`, `pagerduty_escalation_policy`,
  `opsgenie_schedule`, `github_branch_protection`, `github_repository_ruleset`; `.github/pull_request_template.md`
  with a rollback section.
- **Outside the repo** (read-only): `gh api repos/{owner}/{repo}/rulesets`,
  `gh api repos/{owner}/{repo}/branches/{branch}/protection`, `gh api repos/{owner}/{repo}/environments`;
  `gh pr list --state merged --json mergedAt,createdAt` for lead time; the paging tool's schedule and the
  last month's page count; deployment history (`gh api repos/{owner}/{repo}/deployments`).

## Operate it
| Failure | How it shows up | First response |
|---|---|---|
| Pager fatigue | More than two incidents per shift, pages ignored, people leave the rotation | Delete or fix non-actionable alerts; move noisy checks to tickets; fix the top cause |
| Hero dependency | One person answers every incident | Pair the next incidents; write the runbook from the pairing; add them to the rotation as second |
| Review rubber-stamping | Approvals in seconds on large changes | Smaller pull requests; CODEOWNERS for risky paths; automated checks carry the routine |
| Ops person as a bottleneck | Tickets to "ops" queue up; lead time grows | Self-service for the common requests; the ops person builds paths, not tickets |
| Platform nobody adopts | Teams keep their own pipelines | Treat it as a product: interview the teams, fix the most common journey first |

## Cost levers
- **People** are the main cost at every step; the cheapest reliability is fewer, better alerts and managed
  services that remove night work.
- **On-call compensation** follows local law and contracts (Google caps it as a share of salary); budget it
  before promising 24/7.
- **Paging and incident tools** are priced per seat: give seats to responders, not to everyone.
- **Platform team**: worth it when its cost is less than the duplicated work it removes across teams; DORA
  warns of an early dip in throughput and stability, so measure before and after.

## Sources
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics-four-keys/) · DORA · the five metrics and how not to use them (read 2026-12-04)
- [Streamlining change approval](https://dora.dev/capabilities/streamlining-change-approval/) · DORA · peer review over external approval, segregation of duties (read 2026-12-04)
- [Platform engineering](https://dora.dev/capabilities/platform-engineering/) · DORA · platform as a product, start small, J-curve (read 2026-12-04)
- [DORA capabilities](https://dora.dev/capabilities/) · DORA · loosely coupled teams, small batches, continuous delivery (read 2026-12-04)
- [Key concepts](https://teamtopologies.com/key-concepts) · Team Topologies · four team types, interaction modes, cognitive load, thinnest viable platform (read 2026-12-04)
- [On-Call](https://sre.google/workbook/on-call/) · Google SRE workbook · rotation sizes, 12-hour shifts, two incidents per shift, compensation (read 2026-12-04)
- [Being On-Call](https://sre.google/sre-book/being-on-call/) · Google SRE book · 25% on call, 50% ops cap, response times, eight engineers single-site (read 2026-12-04)
- [Eliminating Toil](https://sre.google/sre-book/eliminating-toil/) · Google SRE book · toil and the 50% cap (read 2026-12-04)
- [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) · Google SRE book · every page actionable (read 2026-12-04)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · GitHub · required reviewers on private repos only with Enterprise (read 2026-12-04)
