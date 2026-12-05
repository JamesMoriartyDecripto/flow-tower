# COST-TCO · Managed service or run it ourselves: which costs less in total?

- **Area**: cost
- **Owner**: runtime
- **Related checks**: DOP22 (tested restore), DOP31 (runbooks), DOP36 (alerts have an owner)
- **Last checked**: 2026-12-04

## Short answer
Compare total cost, not the invoice: infrastructure plus the people hours to set up and run it, plus who
answers at 3 a.m., plus the expected cost of the failures it brings, plus the cost of leaving. For a team
with no ops people, a managed database and a managed or simple app runtime almost always win: the price
gap is a few tens a month, the people time is hours a month. Self-running pays when the team already runs
that component well (`skills`), the managed premium is large (hundreds to thousands a month for one
component), and nobody is promised a 24/7 response the team cannot staff. Price the biggest data store first (an analytics
column store, a search cluster, a large database): it is often most of the bill, and its managed and
self-run prices differ the most.

## The ladder
From the least people time to the most. Each step moves work from the provider to the team.

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · All managed | App on a platform service (DigitalOcean App Platform, Google Cloud Run, Amazon ECS Express Mode or Fargate, Render, Fly.io; AWS App Runner is closed to new customers) and a managed database | `ops` 0, `deadline` days or weeks, budget `<1k` | App: Fargate 1 vCPU, 2 GB always on about $36; database: DigitalOcean managed PostgreSQL from $15.15 | Developers only; a few hours a month | Hours to days |
| 2 · VM plus managed data | The app on one or two VMs (Docker or systemd), the database managed, when [RUN-WHERE](RUN-WHERE.md) chose a VM | Linux skills, budget `<100` to `<1k`, a fixed bill wanted | VM: Hetzner CX23 €5.99 (EU locations; availability varies, check before quoting: unavailable on 2026-12-04), a $6 DigitalOcean Droplet, or an OVHcloud VPS (price to verify); database as step 1 | One developer who knows Linux; 2-4 hours a month for OS updates | Days |
| 3 · Self-run on VMs | App and database on VMs, backups scripted to object storage, restore tested | Strong Linux and database skills, budget `<100`, `availability` `99%` or lower | Hetzner CPX22 (2 vCPU, 4 GB) €16.99 in Helsinki (HEL1; availability varies, check before quoting), or a DigitalOcean Droplet of the same size, for app and database | A person who can restore the database alone; 4-8 hours a month plus a quarterly restore test (assumption) | 1-2 weeks |
| 4 · Self-run platform | Own Kubernetes or Nomad cluster, self-run database cluster with replicas and failover | Several services and teams, an ops or platform team exists | Infrastructure is often cheaper per unit; people dominate | At least one full-time ops engineer; 24/7 needs a staffed rotation (see [PROC-TEAM](PROC-TEAM.md)) | Months |
| 5 · Own hardware | Colocation or bare metal for steady, large load | `large` steady load, `>10k` budget, an infrastructure team | Lowest unit cost at scale | An infrastructure team, hardware lifecycle, spares | Quarters |

Prices read 2026-12-04 on the provider pages listed in Sources, excluding VAT; hours are assumptions to
replace with the team's own.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1, or 2 if budget `<100` and Linux skills | Ship fast; a managed database removes backups from the to-do list |
| Tier 1 · first customers | 1 or 2 (database apart from the app host, managed); 3 only with `budget` <100, Linux skills and a tested restore | Recovery in hours needs tested backups; managed gives them without a database expert |
| Tier 2 · growth | 2, with 4 only for a component whose managed premium is large and that the team already runs | Spend people time on the product; self-run selectively |
| Tier 3 · enterprise or regulated | 1-2 on a provider with the needed attestations, or 4 with an ops team | Audit evidence (backups, patching, access logs) comes with the managed service; self-run means producing it |
| `ops` 0 | 1 | Nobody to patch, upgrade or restore |
| `regulated` with data residency or customer-managed keys | The managed service in the right region, or self-run | Choose the step that can produce the evidence; check the provider's certifications |
| `skills` include the component (a DBA, a Kubernetes team) | One step further toward self-run | The people cost is already paid |

## Move up when
Moving up means doing more yourself. Do it only when one of these holds and the TCO sheet says so:
- The managed premium for one component is more than the loaded cost of the hours to run it, for 3 months.
- The managed service lacks a feature the product needs (an extension, a version, a network setting).
- A data rule needs control the provider cannot give (residency, key custody) and no compliant managed option exists.
- Lock-in is `avoid` and the exit cost of the managed service is growing (proprietary APIs in the code).

Move down (back to managed) when: the restore test fails or is skipped, the person who runs it leaves, or
patching falls behind by a release.

## Do not adopt when
- **Self-running the database with nobody who has restored it**: the saving is a few euros a month; one lost
  day of data costs more. Use a managed database or test the restore first (DOP22).
- **Self-running for 99.9% or better without a staffed rotation**: a 24/7 rotation needs at least 6 people
  per site, 8 when one site covers the nights alone (Google SRE, Being On-Call). Below that, buy
  redundancy that heals without a human (managed HA, two instances behind a health-checked load balancer)
  and promise business-hours response.
- **Comparing list prices only**: a cheaper VM that needs four more hours a month is not cheaper.
- **Moving to own hardware to fix a bill that rightsizing would fix**: do [COST-FINOPS](COST-FINOPS.md) steps 2-3 first.

## Minimum good setup
The comparison method, done in a sheet or a markdown table and kept in the repo (`docs/decisions/`):

1. **Fix the requirement first**: `availability`, recovery point and recovery time, `data`, `regulated`.
   Only options that meet all of it are compared.
2. **Pick a horizon**: 12 months for tier 0-1, 36 months for tier 2-3 (commitments and hardware run that long).
3. **For each option, fill six lines** (monthly, in one currency):

| Line | How to estimate |
|---|---|
| Infrastructure | The provider's pricing page or calculator for the sized option, including backups, egress and logs |
| Build | Setup hours x loaded hourly rate, spread over the horizon |
| Run | Routine hours a month (patching, upgrades, backup checks, restore tests, capacity) x rate |
| On-call | Who answers and when; out-of-hours pay or time off; if the promise needs 24/7 and the team cannot staff it, write the gap as risk |
| Risk | Expected incidents a year x (downtime hours x cost of an hour down + recovery hours x rate + penalties); add a data-loss line for self-run data |
| Exit | Hours to move off it x rate, spread over the horizon; higher for proprietary APIs |

4. **Use the team's own loaded rate** (salary plus overhead, per hour). Never invent one; ask the user. If
   unknown, show the break-even rate at which the options cost the same.
5. **Write the assumptions and the trigger to revisit** (a price, a load level, a hire).

Worked example (illustrative, read 2026-12-04; hours and rate are assumptions, not sources): PostgreSQL for a
tier 1 app, 12 months, loaded rate H.
- Self-run on a Hetzner CPX22 (€16.99, Helsinki; availability varies): 16 h setup, 4 h a month to run and test restores. Monthly:
  17 + 4H + 16H/12.
- DigitalOcean managed PostgreSQL ($15.15, single node): 2 h setup, 0.5 h a month. Monthly: about 15 + 0.5H + 2H/12.
- The infrastructure is about the same; the gap is about 4.7H a month. At any H above a few euros an hour
  the managed option is cheaper, before counting the risk line. Self-run wins only at sizes where the
  managed premium reaches hundreds a month.

## Automate
- **All steps**: keep the TCO sheet next to the infrastructure code; refresh infrastructure prices with the
  provider calculators or a cost CLI (Infracost for Terraform) when the design changes.
- **Self-run steps (3-5)**: automate what the managed service did for you, or count it as run hours: OS and
  database patching (unattended upgrades, a maintenance window), backups and a scheduled restore test,
  certificate renewal, disk and replication alerts.
- **Leave manual on purpose**: the decision itself, reviewed when a trigger fires, and major version upgrades.

## Where to look
- **In the repo**: `docs/decisions/`, `adr/`, `*.adr.md` for earlier choices; `docker-compose*.yml` with a
  database service in production; `*.tf` with `aws_db_instance`, `google_sql_database_instance`,
  `digitalocean_database_cluster` (managed) against `hcloud_server`, `aws_instance` plus database packages
  in provisioning (self-run); backup scripts (`pg_dump`, `mongodump`, `restic`, `borg`) and their cron or
  systemd timers; runbooks for restore.
- **Outside the repo** (read-only): the provider bill grouped by service for the last three months
  (`aws ce get-cost-and-usage ...`, `doctl invoice list`, Hetzner console); `aws rds describe-db-instances`,
  `doctl databases list`, `hcloud server list`; the team's on-call schedule; the last restore test date.

## Operate it
| Failure | How it shows up | First response |
|---|---|---|
| Self-run component falls behind on patches | Outdated version alerts, a CVE with no update applied | Schedule the upgrade; if it repeats, move the component to managed |
| The only person who runs it leaves | Nobody can answer how restore works | Write the runbook now (DOP31), test it with someone else, or move to managed |
| Managed bill outgrows the plan | A database line doubles | Rightsize, check storage and IOPS growth, then redo the TCO with current numbers |
| Managed provider outage | Provider status page, all customers affected | Follow the provider's incident; your runbook says what degrades; it counts in the risk line |
| Lock-in discovered at exit | Migration estimate in months | Wrap proprietary APIs behind one module; keep data exportable (standard dumps) |

## Cost levers
- **People time** is the main lever at tier 0-2: every recurring hour a month is a line in the TCO.
- **Managed premium**: grows with size; the break-even moves toward self-run only for large components.
- **Risk**: tested restores and runbooks shrink the risk line more cheaply than any redundancy.
- **Exit**: standard interfaces (PostgreSQL, S3 API, containers) keep the exit line small.

## Sources
- [Cost Optimization design principles](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/principles) · Microsoft · cost model with total cost of ownership, training and hiring costs, SLA penalties against implementation (read 2026-12-04)
- [Cost optimization pillar](https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html) · AWS · evaluate cost when selecting services (read 2026-12-04)
- [On-Call](https://sre.google/workbook/on-call/) · Google SRE workbook · rotation sizes, two incidents per shift, 12-hour shifts (read 2026-12-04)
- [Being On-Call](https://sre.google/sre-book/being-on-call/) · Google SRE book · 8 engineers on one site or 6 per site on two, about six hours per incident (read 2026-12-04)
- [Eliminating Toil](https://sre.google/sre-book/eliminating-toil/) · Google SRE book · what toil is, 50% cap (read 2026-12-04)
- [Multi-AZ DB instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html) · AWS · what a managed standby provides (read 2026-12-04)
- [Hetzner Cloud cost-optimized](https://www.hetzner.com/cloud/cost-optimized/) · Hetzner · CX prices, availability (read 2026-12-04)
- [Hetzner Cloud regular performance](https://www.hetzner.com/cloud/regular-performance/) · Hetzner · CPX prices, availability (read 2026-12-04)
- [Droplet pricing](https://www.digitalocean.com/pricing/droplets) · DigitalOcean · VM prices (read 2026-12-04)
- [Managed database pricing](https://www.digitalocean.com/pricing/managed-databases) · DigitalOcean · managed PostgreSQL prices (read 2026-12-04)
- [AWS App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) · AWS · closed to new customers, ECS Express Mode suggested (read 2026-12-04)
- [AWS Fargate pricing](https://aws.amazon.com/fargate/pricing/) · AWS · managed container compute rates (read 2026-12-04)
