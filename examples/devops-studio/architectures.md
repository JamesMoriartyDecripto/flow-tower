# Reference architectures

The target platform the synthesizer starts from, one per maturity tier ([cards/README.md](cards/README.md)).
Every choice is the "Default by profile" row of the card that owns the piece; each table cell names the card
and its ladder step, so a reader checks the choice at its source. A report changes a default only for a reason
in the findings or the profile, and says it. Monthly costs and people come from the cards' ladders and are
illustrative: they are ranges the cards state, not quotes. The first steps follow
[PROC-ROADMAP](cards/PROC-ROADMAP.md).

## Tier 0 · prototype

**Fits**: `org` solo or startup, no real users or data, `availability` best-effort, `deadline` days.

```
 developer --git push--> [ code host + CI ] --PaaS build--> [ PaaS: app, paid smallest instance ]
                                                               |  TLS by the platform
 user --HTTPS--> [ platform edge ] ----------------------------+--> [ starter managed DB ]
 [ uptime probe ] --> phone              [ email API, free plan ]   [ private bucket ]
```

| Piece | Choice | Card · step |
|---|---|---|
| Runtime and hosts | PaaS from the repo, paid smallest instance once anyone outside the team uses it; one host; no container needed, no orchestrator | [RUN-WHERE](cards/RUN-WHERE.md) 1 · [TOPO-SERVERS](cards/TOPO-SERVERS.md) 1 · [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) 0 or 1 · [RUN-K8S](cards/RUN-K8S.md) 0 |
| Edge and DNS | The platform terminates TLS and routes; limits in the app (Caddy on a VM) | [TOPO-EDGE](cards/TOPO-EDGE.md) 1 (2 on a VM) |
| Data and backups | Serverless or starter managed tier; provider backups and PITR, plus one manual restore test once real data exists; TLS and encryption at rest | [DATA-HOSTING](cards/DATA-HOSTING.md) 1 · [DATA-BACKUPS](cards/DATA-BACKUPS.md) 1 · [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) 1 |
| Files | Private bucket, the app proxies uploads (the PaaS disk is ephemeral) | [DATA-FILES](cards/DATA-FILES.md) 2 (1 on a VM) |
| Email | Provider API on a free plan, SPF/DKIM/DMARC; staging and local to Mailpit | [TOPO-EMAIL](cards/TOPO-EMAIL.md) 1 |
| Infrastructure code | Console settings written down, or bootstrap files in the repo; no state file | [IAC-TOOLS](cards/IAC-TOOLS.md) 1 or 2 |
| CI | One workflow on pull requests and pushes to main, hosted runners; the PaaS build is the artifact | [CD-PIPELINE](cards/CD-PIPELINE.md) 2 · [CD-ARTIFACT](cards/CD-ARTIFACT.md) PaaS build |
| Release and rollback | Runbook deploy, or the PaaS deploying on push; migrations recorded | [CD-RELEASE](cards/CD-RELEASE.md) 1 (2 on push) · [IAC-GITOPS](cards/IAC-GITOPS.md) 1 or 2 · [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 1 or 2 |
| Environments | Local dev with the same backing services, one production | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 1 |
| Secrets and access | PaaS secret settings, `.env.example` with names only; named accounts with MFA, root sealed; inbound 80/443 only | [SEC-SECRETS](cards/SEC-SECRETS.md) 1 · [SEC-ACCESS](cards/SEC-ACCESS.md) 1 · [SEC-NETWORK](cards/SEC-NETWORK.md) 1 |
| Observability and alerts | stdout with rotation, request id; built-in metrics; outside probe to a phone; no tracing | [OBS-LOGS](cards/OBS-LOGS.md) 1 · [OBS-METRICS](cards/OBS-METRICS.md) 1 · [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 1 · [OBS-TRACING](cards/OBS-TRACING.md) 0 |
| Incidents and on-call | Founder gets the phone alert; runbooks for deploy and a leaked secret; an incident log for data loss or leaks; off-site backups if real data | [INC-RESPONSE](cards/INC-RESPONSE.md) 1 · [INC-RUNBOOKS](cards/INC-RUNBOOKS.md) 1 · [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) 1 · [INC-DR](cards/INC-DR.md) 1 · [PROC-TEAM](cards/PROC-TEAM.md) 1 |
| Security operations | The platform patches; deny-by-default routes tested with two users; IG1 hygiene where it applies | [SEC-PATCHING](cards/SEC-PATCHING.md) 1 · [SEC-API](cards/SEC-API.md) 1 · [SEC-BASELINES](cards/SEC-BASELINES.md) 1 |
| Cost controls | One budget alert to a person; all managed | [COST-FINOPS](cards/COST-FINOPS.md) 1 · [COST-TCO](cards/COST-TCO.md) 1 |

**Cost and people (illustrative)**: 5-60 a month per PaaS service ([RUN-WHERE](cards/RUN-WHERE.md) step 1),
5-50 for one host ([TOPO-SERVERS](cards/TOPO-SERVERS.md) step 1); one developer ([PROC-TEAM](cards/PROC-TEAM.md) step 1).

**Skipped on purpose**, with the signal to move up:
- Staging: a release broke production in a way an identical environment would have caught ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md)).
- Infrastructure as code with state: a second environment appears ([IAC-TOOLS](cards/IAC-TOOLS.md)).
- A database apart and managed at step 2: real customer data lands in it ([TOPO-SERVERS](cards/TOPO-SERVERS.md), [DATA-HOSTING](cards/DATA-HOSTING.md)).
- Kubernetes: more than about 10 services or 3 teams with copied platform config ([RUN-K8S](cards/RUN-K8S.md)).

**First steps** ([PROC-ROADMAP](cards/PROC-ROADMAP.md) step 1): secrets out of the repo and history; every
route authenticated; backups off the host with one restore once real data exists; TLS; an outside probe on
`/readyz` that reaches a phone; deploy and rollback as one written command; a budget alert. Step 2 items as
they hurt; revisit when the first paying user arrives.

## Tier 1a · first customers on a PaaS (default)

**Fits**: startup with real users, `availability` 99%, `budget` <1k, few or no ops people.

```
 dev --PR--> [ CI: checks, review, image ] --tag--> [ registry ] --deploy--> [ PaaS app (prod team/app) ]
                                                    on demand --> [ staging, same artifact ]
 user --HTTPS--> [ free CDN proxy ] --> [ platform edge ] --> [ app ] --> [ managed DB + PITR ]
                                                                |  \--> [ queue + worker ] --> [ email API ]
                                       [ private bucket, presigned ]    nightly dump --> [ other account ]
 [ outside probe + error/latency alerts ] --> developers' phones
```

| Piece | Choice | Card · step |
|---|---|---|
| Runtime and hosts | PaaS, production a separate app or team; app and data apart; one measured instance, a queue for slow work | [RUN-WHERE](cards/RUN-WHERE.md) 1 · [TOPO-SERVERS](cards/TOPO-SERVERS.md) 2 · [TOPO-SCALING](cards/TOPO-SCALING.md) 1 + 2 · [RUN-K8S](cards/RUN-K8S.md) 0 |
| Edge and DNS | Platform edge, plus a DNS/CDN proxy on its free plan when the site is public | [TOPO-EDGE](cards/TOPO-EDGE.md) 1 + 3 |
| Data and backups | Managed single instance with PITR; plus a nightly encrypted dump to another account and a restore drill each quarter; retention table and erasure procedure | [DATA-HOSTING](cards/DATA-HOSTING.md) 2 · [DATA-BACKUPS](cards/DATA-BACKUPS.md) 2 · [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) 2 · [DATA-SCALING](cards/DATA-SCALING.md) 1-3 |
| Files | Presigned direct upload and download, versioning, lifecycle rules, a bucket per environment (2 for small files) | [DATA-FILES](cards/DATA-FILES.md) 3 |
| Email | Provider API, and reset, invite and receipt mail sent from a queue | [TOPO-EMAIL](cards/TOPO-EMAIL.md) 1 + 2 |
| Infrastructure code | The PaaS config file in the repo; OpenTofu or Terraform only for cloud resources with more than one environment | [IAC-TOOLS](cards/IAC-TOOLS.md) 2 (+4) |
| CI | Required checks and review on main (on a private repo of a free plan, where the host does not enforce them: the same checks, plus a team rule that nobody merges red, until the plan is upgraded), least-privilege token; the PaaS build while production is the only environment, then a container image built once in CI, tag = version + commit | [CD-PIPELINE](cards/CD-PIPELINE.md) 3 · [CD-ARTIFACT](cards/CD-ARTIFACT.md) 3 · [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) 1 |
| Release and rollback | CD to staging, production by runbook or CD with a recorded go; every deploy tagged; migration tool as a deploy step, tested in CI | [CD-RELEASE](cards/CD-RELEASE.md) 2 / 1-2 · [IAC-GITOPS](cards/IAC-GITOPS.md) 2 · [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 2 + 3's CI |
| Environments | Staging on demand from the same config and artifact; production in its own project or team | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 2 |
| Secrets and access | Platform secrets (2 if config is in git), leak scanner in CI, OIDC or a deploy-scoped token; named accounts with MFA; admin panels behind SSO or an access proxy | [SEC-SECRETS](cards/SEC-SECRETS.md) 1 · [SEC-ACCESS](cards/SEC-ACCESS.md) 1 · [SEC-NETWORK](cards/SEC-NETWORK.md) PaaS row |
| Observability and alerts | PaaS log view and error tracking; built-in metrics plus a duration histogram per route; probe plus error-ratio and latency pages, disk and backup alerts as tickets | [OBS-LOGS](cards/OBS-LOGS.md) 1 · [OBS-METRICS](cards/OBS-METRICS.md) 1 (+2) · [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 1 + 2 · [OBS-TRACING](cards/OBS-TRACING.md) 0 |
| Incidents and on-call | Named weekly owner, one-page process and status page, business hours; runbooks for deploy, rollback, restore, first response, secret rotation; blameless template; drilled rebuild with written RTO/RPO | [INC-RESPONSE](cards/INC-RESPONSE.md) 2 · [INC-RUNBOOKS](cards/INC-RUNBOOKS.md) 1 (+2) · [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) 2 · [INC-DR](cards/INC-DR.md) 2 · [PROC-TEAM](cards/PROC-TEAM.md) 1-2 |
| Security operations | Platform patches the OS; update bot and lockfile scan in CI; deny by default plus rate and size limits; GDPR basics if EU data, cards through a hosted payment page | [SEC-PATCHING](cards/SEC-PATCHING.md) 1 + 2's bot · [SEC-API](cards/SEC-API.md) 1 + 2 · [SEC-BASELINES](cards/SEC-BASELINES.md) 1 + 2 |
| Cost controls | Required tags, non-production on demand, log retention set; all managed | [COST-FINOPS](cards/COST-FINOPS.md) 2 · [COST-TCO](cards/COST-TCO.md) 1 |

**Cost and people (illustrative)**: 30-200 a month for app and data apart ([TOPO-SERVERS](cards/TOPO-SERVERS.md)
step 2), within 5-60 per PaaS service ([RUN-WHERE](cards/RUN-WHERE.md) step 1), plus 0-50 for staging while it
runs ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) step 2); the developers, one named owner in business hours
([PROC-TEAM](cards/PROC-TEAM.md) steps 1-2). With `budget` `<100`: one smallest paid instance (a free tier
sleeps), the database provider's smallest paid plan with daily backups instead of point-in-time recovery, the
nightly dump to object storage in another account, staging only on demand, free tiers for probe and errors;
the target is about 20-60 a month. Below that, tier 1b is cheaper only with the Linux skills it needs.

**Skipped on purpose**:
- A second app instance and a database standby: a contract states 99.9% or deploys cause downtime users notice ([TOPO-SERVERS](cards/TOPO-SERVERS.md)).
- Permanent staging: more than about 3 developers merge to main daily ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md)).
- SLOs and burn-rate alerts: real traffic every hour and a promised 99.9% ([OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md)).
- Tracing: a request touches 3 or more services or a queue and an incident took over an hour to localize ([OBS-TRACING](cards/OBS-TRACING.md)).
- A paging service: more than two people take pages, or a page was missed ([INC-RESPONSE](cards/INC-RESPONSE.md)).

**First steps**: before launch, [PROC-ROADMAP](cards/PROC-ROADMAP.md) step 1 (the tier 0 list, with the database
apart and managed). First month, step 2: CI with tests and lockfiles, integration tests on the real database
version, dependency scanning and the update bot, branch protection with review, config from the environment,
versioned migrations, request ids and no secrets in logs, rate limits before credential checks. First quarter:
step 3 items for the parts that broke.

## Tier 1b · first customers on one VPS

**Fits**: as tier 1a, with `budget` <100 and Linux skills in the team ([RUN-WHERE](cards/RUN-WHERE.md) step 3).

```
 dev --PR--> [ CI: checks, review, tarball or image ] --deploy script--> [ VPS ]
 user --HTTPS--> [ free CDN proxy ] --> [ VPS: Caddy -> app (systemd) -> worker ]
                                           |  SSH only through a tunnel; unattended upgrades
                                           +--> [ managed DB ]  or  [ self-run DB, tested restore ]
                                           +--> [ private bucket ]   nightly dump --> [ other account ]
 [ probe on another provider ] --> phone
```

| Piece | Choice | Card · step |
|---|---|---|
| Runtime and hosts | One VM with a hardened systemd unit (Compose if several processes); the database apart and managed, or self-run only with a tested restore | [RUN-WHERE](cards/RUN-WHERE.md) 3 · [RUN-PROCESS](cards/RUN-PROCESS.md) 1 · [TOPO-SERVERS](cards/TOPO-SERVERS.md) 2 (1 if self-run) · [TOPO-SCALING](cards/TOPO-SCALING.md) 1 + 2 |
| Edge and DNS | Caddy on the host for automatic HTTPS; a free CDN proxy when public | [TOPO-EDGE](cards/TOPO-EDGE.md) 2 + 3 |
| Data and backups | Managed single instance with PITR, or self-run per [COST-TCO](cards/COST-TCO.md) step 3; nightly dump to another account, quarterly drill | [DATA-HOSTING](cards/DATA-HOSTING.md) 2 · [DATA-BACKUPS](cards/DATA-BACKUPS.md) 2 · [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) 2 |
| Files | Bucket with presigned URLs, versioning and lifecycle rules (2 for small files) | [DATA-FILES](cards/DATA-FILES.md) 3 |
| Email | Provider API from a queue; port 25 not used | [TOPO-EMAIL](cards/TOPO-EMAIL.md) 1 + 2 |
| Infrastructure code | cloud-init user-data in the repo, provider image, unattended security updates | [IAC-TOOLS](cards/IAC-TOOLS.md) 2 · [IAC-HOSTS](cards/IAC-HOSTS.md) 2 |
| CI | Required checks and review; a CI-built tarball for systemd (an image for Compose) | [CD-PIPELINE](cards/CD-PIPELINE.md) 3 · [CD-ARTIFACT](cards/CD-ARTIFACT.md) 2 (3) · [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) 1 + 2 if Compose |
| Release and rollback | As 1a: push from CI, recorded go, tagged deploys, migrations as their own step before the code | [CD-RELEASE](cards/CD-RELEASE.md) 2 / 1-2 · [IAC-GITOPS](cards/IAC-GITOPS.md) 2 · [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 2 + 3's CI |
| Environments | Staging on demand from the same scripts | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 2 |
| Secrets and access | `LoadCredential=` or an `EnvironmentFile=` mode 0600; MFA; firewall 80/443, SSH only through a tunnel, VPN or session manager | [SEC-SECRETS](cards/SEC-SECRETS.md) 1 · [SEC-ACCESS](cards/SEC-ACCESS.md) 1 · [SEC-NETWORK](cards/SEC-NETWORK.md) 1 + 2 |
| Observability and alerts | journald with rotation; provider metrics plus a route histogram; probe from another provider, error and latency alerts | [OBS-LOGS](cards/OBS-LOGS.md) 1 · [OBS-METRICS](cards/OBS-METRICS.md) 1 (+2) · [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 1 + 2 |
| Incidents and on-call | As 1a, plus runbooks for disk full and certificate expiry | [INC-RESPONSE](cards/INC-RESPONSE.md) 2 · [INC-RUNBOOKS](cards/INC-RUNBOOKS.md) VM row · [INC-DR](cards/INC-DR.md) 2 · [PROC-TEAM](cards/PROC-TEAM.md) 1-2 |
| Security operations | unattended-upgrades with a reboot window, update bot, CI scan; deny by default plus limits | [SEC-PATCHING](cards/SEC-PATCHING.md) 2 · [SEC-API](cards/SEC-API.md) 1 + 2 · [SEC-BASELINES](cards/SEC-BASELINES.md) 1 + 2 |
| Cost controls | Tags and on-demand staging; a flat-price VM with included traffic | [COST-FINOPS](cards/COST-FINOPS.md) 2 · [COST-TCO](cards/COST-TCO.md) 2 (3 if self-run DB) |

**Cost and people (illustrative)**: 5-50 a month for the VM ([RUN-WHERE](cards/RUN-WHERE.md) step 3); 5-50 with the
database on the host, 30-200 with it apart ([TOPO-SERVERS](cards/TOPO-SERVERS.md) steps 1-2); one person who owns
patching, TLS and backups, 2-4 hours a month for OS updates, 4-8 plus a quarterly restore test if the database
is self-run ([COST-TCO](cards/COST-TCO.md) steps 2-3, assumptions).

**Skipped on purpose**:
- A second VM and a load balancer: a host loss caused an outage you had promised against ([RUN-PROCESS](cards/RUN-PROCESS.md)).
- Ansible: more than about 3 long-lived hosts ([IAC-HOSTS](cards/IAC-HOSTS.md)).
- Containers: more than one runtime on a host, or "works on host A not on B" ([RUN-PROCESS](cards/RUN-PROCESS.md)).
- A self-run database stays only while it is safe: move back to managed when the restore test fails or is skipped, or its owner leaves ([COST-TCO](cards/COST-TCO.md)).

**First steps**: as 1a ([PROC-ROADMAP](cards/PROC-ROADMAP.md) steps 1 then 2), with the VM items first: firewall
and tunnel, cloud-init in the repo, the hardened unit, and one rebuild of the host from the repo, timed.

## Tier 2 · growth

**Fits**: scaleup, `availability` 99.9%, several services or teams.

```
 PR --> [ CI: checks, SAST, scan, SBOM ] --> [ registry ] --> [ permanent staging ] --approve--> prod
 user --HTTPS--> [ cloud load balancer + WAF rules ]
                    |                       |
          [ app instance, zone A ]   [ app instance, zone B ]   (container service or VMs)
                    \_______________________/
                  [ managed HA database: primary + standby ]   [ queue + workers ]
 backups --> [ separate account, object lock ]   [ OpenTofu, state per env ]   [ SLOs, burn-rate pages ]
```

| Piece | Choice | Card · step |
|---|---|---|
| Runtime and hosts | Serverless containers or a managed container service in the cloud the team knows (two VMs behind a load balancer for a VM shop); 2+ instances in different zones, N+1 from a load test; hardened image pipeline; no Kubernetes unless its tier 2 row holds | [RUN-WHERE](cards/RUN-WHERE.md) 2 or 5 (4) · [TOPO-SERVERS](cards/TOPO-SERVERS.md) 3 · [TOPO-SCALING](cards/TOPO-SCALING.md) 3 + 2 · [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) 3 + 4 · [RUN-K8S](cards/RUN-K8S.md) 0 |
| Edge and DNS | Cloud load balancer with health checks and managed WAF rules (or a CDN proxy plus a proxy per host) | [TOPO-EDGE](cards/TOPO-EDGE.md) 4 (or 3 + 2) |
| Data and backups | Managed HA with failover without a human; automated restore drill with alerts, plus a copy in a separate account with object lock; lifecycle by design, masked staging data | [DATA-HOSTING](cards/DATA-HOSTING.md) 3 · [DATA-BACKUPS](cards/DATA-BACKUPS.md) 3 + 4's copy · [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) 3 · [DATA-SCALING](cards/DATA-SCALING.md) 1-5 as measured |
| Files | Presigned URLs; scan and type checks when users share files | [DATA-FILES](cards/DATA-FILES.md) 3 (+4) |
| Email | Queue, and transactional and marketing streams apart | [TOPO-EMAIL](cards/TOPO-EMAIL.md) 2 + 3 |
| Infrastructure code | OpenTofu by default, with Ansible or images for hosts; state per environment, plan in PR from CI with OIDC, scheduled drift plan | [IAC-TOOLS](cards/IAC-TOOLS.md) 4 (+3) · [IAC-STATE](cards/IAC-STATE.md) 4 · [IAC-HOSTS](cards/IAC-HOSTS.md) 3 or 4 on VMs |
| CI | Required checks and review plus static analysis; merge queue and sharding when the signals show; SBOM and provenance once images exist | [CD-PIPELINE](cards/CD-PIPELINE.md) 3 (+4) · [CD-ARTIFACT](cards/CD-ARTIFACT.md) 3 + 4 |
| Release and rollback | CD to staging then production, rolling with health checks and draining; flags for risky changes; expand and contract migrations | [CD-RELEASE](cards/CD-RELEASE.md) 2 + 3 (+4) · [IAC-GITOPS](cards/IAC-GITOPS.md) 2 (4 on Kubernetes) · [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 3 + 4 |
| Environments | Permanent staging in its own account; previews per PR for frontend-heavy teams | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 3 (+4) |
| Secrets and access | SOPS in git or a managed secret store; roles per job, separate accounts and credentials (SSO when headcount churns); private admin access plus edge protection | [SEC-SECRETS](cards/SEC-SECRETS.md) 2 or 3 · [SEC-ACCESS](cards/SEC-ACCESS.md) 2 (3) · [SEC-NETWORK](cards/SEC-NETWORK.md) 2 + 3 |
| Observability and alerts | Managed log store (or self-run Loki); RED and USE metrics; OTel zero-code tracing, then a Collector; SLOs with multi-burn-rate alerts | [OBS-LOGS](cards/OBS-LOGS.md) 2 or 3 · [OBS-METRICS](cards/OBS-METRICS.md) 2 (2b) · [OBS-TRACING](cards/OBS-TRACING.md) 1 then 2 · [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 3 |
| Incidents and on-call | Paging service with escalation, roles for SEV-1/2; runbooks linked from every page and scripted; reviewed postmortems; drilled rebuild plus isolated immutable copies | [INC-RESPONSE](cards/INC-RESPONSE.md) 3 (+4) · [INC-RUNBOOKS](cards/INC-RUNBOOKS.md) 2 + 3 · [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) 3 · [INC-DR](cards/INC-DR.md) 2 + 3 · [PROC-TEAM](cards/PROC-TEAM.md) 2-3 |
| Security operations | Hardened base images and triage by KEV and EPSS; API spec as contract, ZAP on staging; law-driven minimum, SOC 2 or ISO 27001 when sales ask | [SEC-PATCHING](cards/SEC-PATCHING.md) 3 · [SEC-API](cards/SEC-API.md) 1-3 (+4) · [SEC-BASELINES](cards/SEC-BASELINES.md) 2 (3) |
| Cost controls | Rightsizing, anomaly alerts, unit cost; commitments once usage is steady; self-run only selectively | [COST-FINOPS](cards/COST-FINOPS.md) 3 then 4 · [COST-TCO](cards/COST-TCO.md) 2 |

**Cost and people (illustrative)**: 100-1k a month for two instances and an HA database
([TOPO-SERVERS](cards/TOPO-SERVERS.md) step 3); a managed container service spans 100-5,000
([RUN-WHERE](cards/RUN-WHERE.md) step 5), two VMs behind a load balancer 50-500 (step 4); permanent staging
20-60% of production ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) step 3). People: developers on call, then a
first ops hire ([PROC-TEAM](cards/PROC-TEAM.md) steps 2-3); 99.9% around the clock needs self-healing redundancy
plus a business-hours promise, or a staffed rotation (8 people on one site, or 6 per site across two), never one
part-time person. When the biggest store is an analytics or search engine (ClickHouse, OpenSearch), price it
first ([COST-TCO](cards/COST-TCO.md)): its managed and self-run prices differ the most. Keep it self-run only
while two people can restore it; the data row's backups, separate-account copy and drill apply to it as to
the main database.

**Skipped on purpose**:
- Kubernetes: 10+ services or a team that knows it, and two people to operate it on call ([RUN-K8S](cards/RUN-K8S.md)).
- Three zones with static headroom: a zone outage would cost more per hour than a year of the extra capacity ([TOPO-SERVERS](cards/TOPO-SERVERS.md)).
- Canary analysis: change fail rate above about 15% over a quarter ([CD-RELEASE](cards/CD-RELEASE.md)).
- A FinOps practice: more than one team shares the bill or it passes about 10k a month ([COST-FINOPS](cards/COST-FINOPS.md)).
- Just-in-time access: more than about 10 people hold production access ([SEC-ACCESS](cards/SEC-ACCESS.md)).

**First steps**: before launch, [PROC-ROADMAP](cards/PROC-ROADMAP.md) steps 1-2; first month, step 3 (staging with
the same artifact and IaC, locked state, identifiable artifacts, structured logs, SLIs then SLOs, a load test,
rotation and blameless reviews); first quarter, step 4 (no single point of failure that matters, recorded
production approvals, burn-rate alerts, capacity tested, commitments on steady compute).

## Tier 3 · enterprise or regulated

**Fits**: enterprise, or `regulated` not `no`, or `availability` 99.95%+.

```
 PR --> [ CI: no bypass, signed SBOM, provenance ] --> [ private registry ] --> dev -> test -> pre-prod
                                                         reviewer not the author --> prod (change record)
 user --> [ edge: WAF, DDoS response, API quotas ] --> [ LB across zones in an approved region ]
            [ app: managed container service, private subnets, egress allow-list ] x zones
            [ managed HA DB, customer-managed key ]   [ audit log store ]   [ SIEM as asked ]
 backups --> [ segregated account, immutable, cross-region ]   [ JIT access, SSO, session records ]
```

| Piece | Choice | Card · step |
|---|---|---|
| Runtime and hosts | Managed container service in an approved region (Kubernetes only where a platform team runs it); zones sized to lose one (regulated: at least two instances, size from the recovery objectives); signed, gated images | [RUN-WHERE](cards/RUN-WHERE.md) 5 (6) · [TOPO-SERVERS](cards/TOPO-SERVERS.md) 4 (regulated: 3 at least) · [TOPO-SCALING](cards/TOPO-SCALING.md) 3 or 4 + 5 · [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) 3 · [RUN-K8S](cards/RUN-K8S.md) 4 or managed service |
| Edge and DNS | Load balancer with managed WAF; enterprise edge (bot management, API gateway, DDoS response) as the threat model asks | [TOPO-EDGE](cards/TOPO-EDGE.md) 4 + 5 |
| Data and backups | Managed HA, self-run only when residency or a contract requires it; immutable, segregated copies; field-level protection for named fields | [DATA-HOSTING](cards/DATA-HOSTING.md) 3 · [DATA-BACKUPS](cards/DATA-BACKUPS.md) 4 · [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) 3 + 4 · [DATA-SCALING](cards/DATA-SCALING.md) as tier 2 + 6 |
| Files | Processing pipeline; retention lock, replication, access logs, keys in KMS as required | [DATA-FILES](cards/DATA-FILES.md) 4 + 5 |
| Email | Separate streams or a second provider, under a data processing agreement, region chosen, DMARC `p=reject` | [TOPO-EMAIL](cards/TOPO-EMAIL.md) 3 or 4 |
| Infrastructure code | OpenTofu or Terraform with a platform layer; client-side state encryption, policy as code, run history | [IAC-TOOLS](cards/IAC-TOOLS.md) 4 + 5 · [IAC-STATE](cards/IAC-STATE.md) 5 + 6 · [IAC-HOSTS](cards/IAC-HOSTS.md) 4 + 5 on VMs |
| CI | Required checks and review with no bypass, audit log kept; SBOM and provenance, signatures verified when customers or auditors ask | [CD-PIPELINE](cards/CD-PIPELINE.md) 3 · [CD-ARTIFACT](cards/CD-ARTIFACT.md) 4 then 5 |
| Release and rollback | Required reviewers who are not the author, deploy history, change records; zero-downtime; migrations reviewed by a second person, output kept | [CD-RELEASE](cards/CD-RELEASE.md) 2 + 3 · [IAC-GITOPS](cards/IAC-GITOPS.md) 2 protected (5 on Kubernetes) · [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 4 |
| Environments | Governed chain dev, test, pre-prod, production with one promoted artifact and approvals | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 5 |
| Secrets and access | Managed secret store (a secrets platform only for dynamic credentials or PKI); SSO plus just-in-time access; segmented network with egress control | [SEC-SECRETS](cards/SEC-SECRETS.md) 3 · [SEC-ACCESS](cards/SEC-ACCESS.md) 3 + 4 · [SEC-NETWORK](cards/SEC-NETWORK.md) 3 + 4 |
| Observability and alerts | Managed log store in an approved region, or self-run Loki or a full-text index where residency or cost asks for it, plus a separate audit log; HA metrics with long retention; Collector with redaction; organisation-wide SLOs | [OBS-LOGS](cards/OBS-LOGS.md) 3 or 4 · [OBS-METRICS](cards/OBS-METRICS.md) 3 or 4 · [OBS-TRACING](cards/OBS-TRACING.md) 2 or 3 · [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 4 |
| Incidents and on-call | Incident roles plus regulated classification and reporting clocks; audited runbooks; learning programme and regulator reviews; isolated copies, pilot light or warm standby only where the RTO or a regulator demands | [INC-RESPONSE](cards/INC-RESPONSE.md) 4 + 5 · [INC-RUNBOOKS](cards/INC-RUNBOOKS.md) 3 + 4 or 5 · [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) 4 + 5 · [INC-DR](cards/INC-DR.md) 3 (+4-5) · [PROC-TEAM](cards/PROC-TEAM.md) 3-5 |
| Security operations | Image triage plus fleet patch management; API controls 1-4, gateway and sender-constrained tokens where the frame asks; attested and regulated operations | [SEC-PATCHING](cards/SEC-PATCHING.md) 3 + 4 · [SEC-API](cards/SEC-API.md) 1-4 (5) · [SEC-BASELINES](cards/SEC-BASELINES.md) 3 + 4 |
| Cost controls | Commitments and a FinOps practice; managed services on an attested provider (or self-run with an ops team) | [COST-FINOPS](cards/COST-FINOPS.md) 4-5 · [COST-TCO](cards/COST-TCO.md) 1-2 (4) |

**Cost and people (illustrative)**: 1k-10k a month for the zone-loss-proof step
([TOPO-SERVERS](cards/TOPO-SERVERS.md) step 4); a managed container service 100-5,000
([RUN-WHERE](cards/RUN-WHERE.md) step 5); managed Kubernetes about 73 per cluster plus nodes, load balancers and
observability, usually 2+ clusters ([RUN-K8S](cards/RUN-K8S.md) step 4). People: a first ops hire up to an SRE
team ([PROC-TEAM](cards/PROC-TEAM.md) steps 3-5); 99.95%+ needs a staffed rotation, and a common sizing (the Google
SRE book's) is 6 people per site on two sites, or 8 on one; audit and tooling come on top ([SEC-BASELINES](cards/SEC-BASELINES.md) step 3-4).

**Skipped on purpose**:
- A second region: a contract term, a regulator's finding, or an RTO shorter than a region outage the provider has had ([TOPO-SERVERS](cards/TOPO-SERVERS.md), [INC-DR](cards/INC-DR.md)).
- A self-run database: a contract or regulator requires data on hardware you control, or a key outside the provider ([DATA-HOSTING](cards/DATA-HOSTING.md)).
- A secrets platform: short-lived per-service credentials or an internal CA become a requirement ([SEC-SECRETS](cards/SEC-SECRETS.md)).
- Canary analysis: change fail rate above about 15% over a quarter ([CD-RELEASE](cards/CD-RELEASE.md)).
- Self-hosted runners: hosted minutes cost more than own build machines, or residency is a contract term ([CD-PIPELINE](cards/CD-PIPELINE.md)).

**First steps**: before go-live, [PROC-ROADMAP](cards/PROC-ROADMAP.md) steps 1-3 and the step 5 items the frame
demands; first month, step 4; first quarter, step 5 complete and audited (separation of duties with evidence,
tested recovery objectives on a schedule, dynamic scans in staging, field-level protection, vendor and change
records for the frame).

**Small team in a regulated frame** (`regulated` selects tier 3, but `budget` is under 1k and `ops` is 0; a
startup asked for SOC 2 by its first enterprise customer, for example): build the smallest setup that
produces the frame's evidence, on managed services whose own certifications cover the layers below.

- Runtime: the tier 2 shape on a managed container service or PaaS, two instances in two zones; zone-loss
  capacity, a service mesh and a SIEM go to "not now".
- Data: managed database with high availability and point-in-time recovery, backups copied to a separate
  account with object lock, one timed restore before the customer arrives.
- Change and access: the tier 3 CI row as far as the plan allows, with the recorded go as evidence where the
  plan cannot enforce it; SSO or MFA on every provider, a quarterly access review, offboarding tickets.
- Response: business hours plus self-healing redundancy, written in the contract; 24/7 only when a contract
  requires it, then through a provider ([PROC-TEAM](cards/PROC-TEAM.md)).
- The compliance workstream (scope, policies, risk assessment, vendor list) has its own owner
  ([SEC-BASELINES](cards/SEC-BASELINES.md)).

Cost (illustrative): a few hundred a month for the platform, plus the auditor and any compliance tool, which
are not infrastructure lines.

## Same service, two profiles

One HTTP API with a PostgreSQL-compatible database, placed twice. **Startup**: `org` startup, team 2, `ops` 0,
`budget` <1k, `load` small, `availability` 99%, `regulated` no, `data` personal: tier 1a. **Bank vendor**: the
same API sold to EU banks whose contracts carry DORA clauses (an ICT third party, [SEC-BASELINES](cards/SEC-BASELINES.md)),
`availability` 99.9% in the contract, `data` sensitive: tier 3. With two people the vendor cannot separate
duties; it records each go and states the gap ([CD-RELEASE](cards/CD-RELEASE.md) solo row) until it staffs the roles.

| Piece | Startup (tier 1a) | Bank vendor (tier 3, DORA) | Why it differs |
|---|---|---|---|
| Runtime and hosts | PaaS, app and data apart ([RUN-WHERE](cards/RUN-WHERE.md) 1, [TOPO-SERVERS](cards/TOPO-SERVERS.md) 2) | Managed container service in an approved region, 2+ zones ([RUN-WHERE](cards/RUN-WHERE.md) 5, [TOPO-SERVERS](cards/TOPO-SERVERS.md) 3 at least) | Audit logs, IAM, residency and attestations; 99.9% cannot absorb a rebuild |
| Edge and DNS | Platform edge + free CDN proxy ([TOPO-EDGE](cards/TOPO-EDGE.md) 1 + 3) | Load balancer + managed WAF, step 5 as the threat model asks ([TOPO-EDGE](cards/TOPO-EDGE.md) 4 + 5) | Defence in depth, audited and logged edge decisions |
| Data and backups | Managed with PITR, dump to another account ([DATA-HOSTING](cards/DATA-HOSTING.md) 2, [DATA-BACKUPS](cards/DATA-BACKUPS.md) 2) | Managed HA, customer-managed key, immutable segregated copies ([DATA-HOSTING](cards/DATA-HOSTING.md) 3, [DATA-BACKUPS](cards/DATA-BACKUPS.md) 4) | DORA Art. 12: restore tests on segregated systems |
| Files | Presigned, versioned bucket ([DATA-FILES](cards/DATA-FILES.md) 3) | Pipeline, retention lock, access logs, KMS keys ([DATA-FILES](cards/DATA-FILES.md) 4 + 5) | Audited access and retention |
| Email | API from a queue ([TOPO-EMAIL](cards/TOPO-EMAIL.md) 1 + 2) | DPA, region, DMARC `p=reject` ([TOPO-EMAIL](cards/TOPO-EMAIL.md) 3 or 4) | Spoofing protection and data residency |
| Infrastructure code | PaaS config file ([IAC-TOOLS](cards/IAC-TOOLS.md) 2) | OpenTofu with policy as code, encrypted state ([IAC-TOOLS](cards/IAC-TOOLS.md) 4 + 5, [IAC-STATE](cards/IAC-STATE.md) 5 + 6) | A record of every apply; state holds sensitive attributes |
| CI | Required checks and review ([CD-PIPELINE](cards/CD-PIPELINE.md) 3), image ([CD-ARTIFACT](cards/CD-ARTIFACT.md) 3) | No bypass, audit log, SBOM and provenance ([CD-PIPELINE](cards/CD-PIPELINE.md) 3, [CD-ARTIFACT](cards/CD-ARTIFACT.md) 4) | DORA Art. 9 change management, traceability to the running artifact |
| Release and rollback | Recorded go, tagged deploys ([CD-RELEASE](cards/CD-RELEASE.md) 1-2) | Reviewer not the author, change records, zero-downtime ([CD-RELEASE](cards/CD-RELEASE.md) 2 + 3, [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) 4) | Separation of duties, audit trail |
| Environments | Staging on demand ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 2) | Governed chain with approvals ([TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) 5) | Segregation of environments is audited |
| Secrets and access | Platform secrets, MFA ([SEC-SECRETS](cards/SEC-SECRETS.md) 1, [SEC-ACCESS](cards/SEC-ACCESS.md) 1) | Managed store with read log, SSO + just-in-time, segmented network with egress control ([SEC-SECRETS](cards/SEC-SECRETS.md) 3, [SEC-ACCESS](cards/SEC-ACCESS.md) 3 + 4, [SEC-NETWORK](cards/SEC-NETWORK.md) 3 + 4) | Who read what, access reviews, DORA Art. 9 least privilege |
| Observability and alerts | PaaS logs, probe, error and latency alerts ([OBS-LOGS](cards/OBS-LOGS.md) 1, [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 1 + 2) | Audit log apart, Collector redaction, organisation-wide SLOs ([OBS-LOGS](cards/OBS-LOGS.md) 3 or 4, [OBS-TRACING](cards/OBS-TRACING.md) 2, [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) 4) | Sensitive data in telemetry; documented thresholds |
| Incidents and on-call | Named owner, business hours ([INC-RESPONSE](cards/INC-RESPONSE.md) 2, [INC-DR](cards/INC-DR.md) 2) | Roles, classification, reporting clocks ([INC-RESPONSE](cards/INC-RESPONSE.md) 4 + 5, [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) 4 + 5, [INC-DR](cards/INC-DR.md) 3) | DORA major-incident reports start within hours of classification |
| Security operations | Platform patches, bot, API limits ([SEC-PATCHING](cards/SEC-PATCHING.md) 1, [SEC-API](cards/SEC-API.md) 1 + 2) | Triage timelines, patch evidence, attested operations ([SEC-PATCHING](cards/SEC-PATCHING.md) 3 + 4, [SEC-BASELINES](cards/SEC-BASELINES.md) 3 + 4) | Auditors ask for timelines met and exceptions approved |
| Cost controls | Tags, on-demand staging, all managed ([COST-FINOPS](cards/COST-FINOPS.md) 2, [COST-TCO](cards/COST-TCO.md) 1) | Commitments and allocation; managed services on an attested provider ([COST-FINOPS](cards/COST-FINOPS.md) 4-5, [COST-TCO](cards/COST-TCO.md) 1-2) | Audit evidence comes with the managed service; finance asks for forecasts |
