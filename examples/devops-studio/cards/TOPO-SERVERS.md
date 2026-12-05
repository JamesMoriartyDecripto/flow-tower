# TOPO-SERVERS · How many servers do we need, and where?

- **Area**: topology
- **Owner**: runtime
- **Related checks**: DOP22, DOP28, DOP38, DOP42
- **Last checked**: 2026-12-04

## Short answer
[RUN-WHERE](RUN-WHERE.md) picks the platform (a PaaS by default at tier 0-1); this card counts instances.
One app instance plus tested off-host backups is the right start for `best-effort` and `99%`: 99% allows
7.2 hours of downtime a month, which a rebuild from code and backups fits in. With real data the database
lives apart from the app host and is managed by default. A
`99.9%` promise (43 minutes a month) needs no single point of failure on the request path: at least two
app instances behind a load balancer in two availability zones, and a managed database with a standby.
`99.95%+` adds capacity that survives the loss of a zone without scaling (static stability), tested
failover, and a staffed on-call rotation. A second region is worth it only when a contract, a regulator or a recovery
objective demands it. The app tier must be stateless before any of this works.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · one host | One PaaS instance, or (if [RUN-WHERE](RUN-WHERE.md) chose a VM) one VM running proxy, app and the database only at tier 0, or at tier 1 with `budget <100`, Linux skills and a tested restore ([COST-TCO](COST-TCO.md) step 3); nightly off-host backups. Examples: Render, Fly.io, Railway, Cloud Run with one instance; a Hetzner shared plan such as CX23 in an EU location (location to verify; availability varies, check before quoting: on 2026-12-04 the shared plans showed as unavailable), or a DigitalOcean or OVHcloud VM | `best-effort`, `99%`; tier 0, tier 1 without real data | 5-50 | none on a PaaS; basic Linux on a VM | a day |
| 2 · app and data apart | The database moves to a managed service (RDS, Cloud SQL, Azure Database, Neon, Supabase, a provider's managed Postgres/Mongo); its own self-run VM only per [COST-TCO](COST-TCO.md); app host is disposable and rebuilt from code | real customer data, `99%`, deploys that must not risk the data; tier 1 default | 30-200 | same, plus restore practice | days |
| 3 · two app instances behind a load balancer | 2+ stateless app instances in different zones behind a load balancer with health checks; database with a synchronous standby in another zone (Multi-AZ, HA option) | `99.9%`; zero-downtime deploys; tier 2 | 100-1k | 99.9% around the clock needs redundancy that heals without a human (managed HA, two instances behind a health-checked load balancer) plus a business-hours promise, or a staffed rotation ([PROC-TEAM](PROC-TEAM.md)); never one part-time person; IaC | 1-3 weeks |
| 4 · zone-loss proof (static stability) | 3 zones, each able to carry the load if one zone is lost (about 150% of peak in total), cross-zone health checks, failover drills | `99.95%+`, revenue loss per hour is large; tier 3 | 1k-10k | staffed on-call rotation (at least 8 people on one site, or 6 per site across two, [PROC-TEAM](PROC-TEAM.md)); with fewer, a business-hours promise on self-healing redundancy, or nights covered by a contracted operations provider; SLOs, game days | 1-3 months |
| 5 · multi-region | Warm standby or pilot light in a second region; or active/active with a data model that allows it | contract or regulator requires surviving a region loss; data residency in two jurisdictions | 2x step 4 or more | dedicated platform team | quarters |

Costs are illustrative except where a source states a price: a Hetzner LB11 load balancer is EUR 7.49 a
month excluding VAT, offered in FSN1, NBG1, HEL1, HIL, ASH and SIN (read 2026-12-04; availability varies,
check before quoting). Alternatives: a DigitalOcean or OVHcloud load balancer (price to verify).

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | Anything more is cost with no user to protect; keep secrets and any real data backed up |
| Tier 1 · first customers, `99%` | 2 with real data (managed database); 1 only with `budget <100`, Linux skills and a tested restore ([COST-TCO](COST-TCO.md) step 3) | 99% is 7.2 h a month: a scripted rebuild plus restore fits; separating data makes the app host disposable |
| Tier 2 · growth, `99.9%` | 3, with self-healing redundancy and a business-hours promise or a staffed rotation | 43 min a month cannot absorb a host rebuild or a restore; one zone is a single point of failure (AWS REL10-BP01 risk: high) |
| Tier 3 · enterprise or `99.95%+` | 4 | 21.6 min a month; capacity must already exist when a zone fails, because the control plane is least reliable then |
| Regulated (DORA, PCI DSS, HIPAA) | 3 at least, 4 if the availability target says so | Regulation asks for tested recovery, not for a number of servers; size from the recovery objectives the contract or register states |
| Data residency in one country | 3 or 4, never 5 abroad | Multi-zone inside the region is the recommended way to raise availability without moving data (Azure availability-zone guidance) |
| No ops people (`ops: 0`) | 2 on a PaaS with a managed DB | Pay the provider to run the redundant parts; do not run a database cluster nobody can repair |
| `availability: unknown` | 1 for tier 0, 2 for tier 1 | Ask for the promise in writing before buying redundancy |

## Move up when
- **Promise changes**: a contract, SLA or tender states `99.9%` or more → step 3. Do the arithmetic
  first: hard dependencies multiply (three 99.99% parts in series give about 99.97%), so the app cannot
  promise more than its database, provider and DNS give together.
- **Recovery time measured above the budget**: the last restore or rebuild drill took longer than the
  monthly error budget (7.2 h at 99%, 43 min at 99.9%) → move data off the host (step 2) or add the second
  instance (step 3).
- **Deploys cause downtime users notice**: restarts drop requests, or deploys are moved to nights → two
  instances with a drain (DOP38) and a health-checked load balancer (step 3).
- **Host failures in the incident log**: more than one hardware or provider incident a quarter took the
  service down → step 3.
- **A zone outage would cost more per hour than a year of the extra capacity** → step 4.
- **A second region is a contract term, a regulator's finding, or the RTO is shorter than a region outage
  the provider has had** → step 5, starting with pilot light.

## Do not adopt when
- **Two servers but one database on one of them**: the second app server adds cost and leaves the real
  single point of failure. Fix the data tier first (step 2), or accept step 1.
- **Multi-region for a `99.9%` promise**: AWS lists "multi-Region when multi-AZ meets the requirements" as
  an anti-pattern. Multi-zone covers the common failures; regions add asynchronous replication and doubled
  foundations.
- **Stateful app instances** (sessions in memory, uploads on local disk, cron on every node): a load
  balancer in front makes it worse. Move sessions to the database or Redis, files to object storage, and
  jobs to one scheduler first.
- **Redundancy nobody tests**: a standby that has never taken traffic is a hope, not a design. Without a
  drill, stay a step lower and spend on backups and monitoring.
- **More nines than users notice**: the SRE book's example puts the value of moving a 1M-revenue service
  from 99.9% to 99.99% at about 900. Each nine can cost far more than the last.

## Minimum good setup
**Every step**
- Write down the availability target and recovery objectives (RTO, RPO) and compute the downtime budget
  from the SRE availability table: 99% = 7.2 h/month, 99.9% = 43.2 min, 99.95% = 21.6 min, 99.99% = 4.3 min.
- Off-host, automated backups with a tested restore (DOP22) and an external uptime probe on a health route
  that fails when a dependency fails (DOP28).
- The host is rebuilt from code (IaC or a script in the repo), never repaired by hand.

**Step 1**
- On a VM (if [RUN-WHERE](RUN-WHERE.md) chose one): supervisor with restart limits (systemd or the container runtime),
  unattended security updates, a firewall that opens 80 and 443 only; SSH (22) only from a tunnel, VPN or
  admin IPs ([SEC-NETWORK](SEC-NETWORK.md) step 2), never open to the internet from tier 1.
- Database bound to localhost or a private network, never public; dumps copied off the host daily.

**Step 3**
- Stateless app: config from the environment, sessions and files outside the instance, one instance runs
  scheduled jobs (or a queue does).
- Load balancer health check on the app's health route; deregistration delay longer than the slowest
  request; the app drains on SIGTERM (DOP38).
- Instances in at least two zones, each sized to carry the full load alone (otherwise losing one
  overloads the other).
- Managed database with a synchronous standby in another zone; know its failover time (often a minute or
  two: to verify per service) and make the app reconnect.

**Step 4**
- Capacity per zone such that the remaining zones carry peak: with 3 zones, run each at no more than about
  66% of its load-tested capacity (AWS static stability).
- Do not depend on launching instances during the incident; scale-out is for growth, not for failover.
- Run a zone-loss drill (AWS FIS AZ interruption, or remove a zone from the load balancer) every quarter.

## Automate
- Step 1: backups, certificate renewal, OS security updates, an uptime probe; leave rebuilds as a
  documented script run by a person.
- Step 2-3: IaC for hosts, load balancer and database (Terraform/OpenTofu, Pulumi, CloudFormation), health
  checks, instance replacement (auto-healing groups, managed instance groups, VM scale sets).
- Step 4-5: failover routing (Route 53 health checks, Global Accelerator, Azure Front Door, Cloud Load
  Balancing), scheduled drills. Keep the decision to fail over a region manual unless it is rehearsed: a
  wrong automatic region failover can lose writes.

## Where to look
- **In the repo**: `docker-compose*.yml` with the database next to the app (step 1); `*.tf` / `*.tofu` with
  `aws_lb`, `aws_autoscaling_group`, `multi_az`, `availability_zone`, `google_compute_region_instance_group_manager`,
  `azurerm_*` `zones`; `render.yaml` / `fly.toml` (`min_machines_running`, `[[vm]]`, regions);
  Kubernetes `replicas`, `topologySpreadConstraints`, `PodDisruptionBudget`; a health route
  (`/livez`, `/readyz`, `/healthz`, or older `/health`, `/ready`); session store config (`express-session`, `connect-redis`); local
  upload paths.
- **Outside the repo** (read-only): `aws ec2 describe-instances --query 'Reservations[].Instances[].Placement'`,
  `aws elbv2 describe-target-health`, `aws rds describe-db-instances --query 'DBInstances[].MultiAZ'`;
  `gcloud compute instances list`, `gcloud sql instances describe` (availabilityType);
  `az vm list -d`; `hcloud server list`, `hcloud load-balancer list`; `fly status`; the provider's status
  page and SLA for each dependency.

## Operate it
- **Host down (step 1)**: probe alerts; rebuild from code on a new host, restore the last backup, switch
  DNS or the floating IP. Measure the time: it is the RTO you really have.
- **One instance unhealthy (step 3)**: the load balancer removes it; replace, do not repair. If both turn
  unhealthy together, suspect a shared dependency (database, DNS, a bad deploy), not the hosts.
- **Database failover**: brief write errors and reconnects; check the app retries with backoff and that
  connection pools recover without a restart.
- **Zone loss (step 4)**: shift traffic away from the zone, do not wait for scaling; watch the remaining
  zones' saturation.
- **Split brain or stale DNS after failover**: short TTLs on failover records; never two writable primaries.
- Runbooks: deploy, rollback, restore, failover (DOP31).

## Cost levers
- Step 1-2: the bill is the VM and the managed database; right-size from measured CPU and memory, use
  provider prices in cheaper regions where latency and residency allow.
- Step 3: two small instances usually cost about the same as one large; managed database HA roughly doubles
  the database line (illustrative). Cross-zone data transfer is charged on some clouds (AWS, GCP: to verify
  for your traffic) and free on Azure.
- Step 4: spreading over 3 zones instead of 2 lowers the spare capacity each zone needs (50% each with 2
  zones, about 33% with 3).
- Step 5: pilot light keeps the second region at minimum size; accept a longer RTO for a much smaller bill.

## Sources
- [Availability table](https://sre.google/sre-book/availability-table/) · Google SRE book · downtime per month and year for each target (read 2026-12-04)
- [Embracing Risk](https://sre.google/sre-book/embracing-risk/) · Google SRE book · cost of each extra nine, error budgets, "100% is never the right target" (read 2026-12-04)
- [Availability (Reliability Pillar)](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/availability.html) · AWS (marked historical, superseded by the framework) · dependency and redundancy arithmetic, MTBF/MTTR estimate, targets by application type (read 2026-12-04)
- [REL10-BP01 Deploy the workload to multiple locations](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel10-bp01.html) · AWS Well-Architected · at least two AZs, multi-Region only for extreme needs, anti-patterns, risk high (read 2026-12-04)
- [REL11-BP05 Use static stability](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel11-bp05.html) · AWS Well-Architected · pre-provisioned capacity per zone, data tier must also survive (read 2026-12-04)
- [Static stability using Availability Zones](https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones) · Amazon Builders' Library · 3 zones at 150%, each at 66% of tested load (read 2026-12-04)
- [Amazon Compute SLA](https://aws.amazon.com/compute/sla/) · AWS · 99.5% per instance, 99.99% per region only when spread over two or more AZs (read 2026-12-04)
- [What are Azure availability zones?](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview) · Microsoft · zonal vs zone-redundant, ~2 ms inter-zone latency target, no inter-zone transfer charge, multi-zone for residency-bound workloads (read 2026-12-04)
- [Hetzner Cloud](https://www.hetzner.com/cloud) · Hetzner · plan lines; Cost-Optimized shown as currently not available (read 2026-12-04)
- [Being On-Call](https://sre.google/sre-book/being-on-call/) · Google SRE book · at least 8 engineers for one site, 6 per site for two sites (read 2026-12-04)
- [Hetzner Cloud Load Balancer](https://www.hetzner.com/cloud/load-balancer) · Hetzner · LB11 price and locations, health checks, proxy protocol (read 2026-12-04)
