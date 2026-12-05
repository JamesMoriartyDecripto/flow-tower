# OBS-ALERTS-SLO · How do we know it is down, and who gets woken up for what?

- **Area**: observability
- **Owner**: observability
- **Related checks**: DOP28, DOP36, DOP30 (DOP31 runbooks: [INC-RUNBOOKS](INC-RUNBOOKS.md))
- **Last checked**: 2026-12-04

## Short answer
Day one: an external uptime probe on a health endpoint that checks the app's dependencies, plus a
dead man's switch for every cron job and backup, alerting a phone and not only an inbox. Page a human only
for user impact (the site is down, errors or latency over a threshold), never for causes like high CPU.
Once there is real traffic, write one SLO per user journey (availability and latency over 28 days) and
replace threshold pages with multiwindow burn-rate alerts. The `availability` promise sets who must be
reachable: at `99.9%` a month allows about 43 minutes of downtime, which a single person who sleeps cannot
guarantee. Around the clock it needs redundancy that heals without a human (managed HA, two instances behind
a health-checked load balancer) plus a business-hours response promise, or a staffed rotation
([PROC-TEAM](PROC-TEAM.md)).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · outside probe | uptime probe from another provider (UptimeRobot, Better Stack, Grafana Cloud synthetic checks, self-run Uptime Kuma or blackbox_exporter on a different host) on `/readyz` (or `/healthz`); dead man's switch for jobs (Healthchecks.io or self-hosted Healthchecks); push or SMS to a phone | tier 0-1, every deployed service | 0 (UptimeRobot free: 50 monitors at 5 min; Healthchecks.io free: 20 checks) | anyone | an hour |
| 2 · symptom alerts | thresholds on error ratio and latency from metrics (Prometheus + Alertmanager, Grafana Alerting, CloudWatch alarms), grouped and routed: page vs chat | tier 1-2, real traffic, metrics in place ([OBS-METRICS](OBS-METRICS.md)) | 0 to tens (CloudWatch $0.10 per alarm metric-month after 10 free) | one developer owns the rules | a day |
| 3 · SLOs and burn rate | SLIs recorded, SLO per journey, error budget and a written budget policy, multiwindow multi-burn-rate alerts (Sloth or Pyrra generate the rules; Grafana SLO or vendor SLO features); an on-call rotation with a paging tool | tier 2, `99.9%`, several services, a team | paging tool per user (vendor pricing) | a rotation (see People) | a week, then a monthly review |
| 4 · organisation-wide | SLOs per customer-facing journey and per dependency, error budget policy signed by product, alert review in each postmortem, follow-the-sun routing | tier 3, `99.95%+`, many teams, regulated incident reporting | tool licences per responder | multiple rotations, incident commander role | ongoing |

**People**: a sustainable 24/7 rotation needs at least 6 people per site, 8 when one site covers the nights
alone, and at most 2 incidents per 12-hour shift (Google SRE book, Being On-Call). A smaller team offers
business-hours response plus best-effort nights, and promises `99.9%` around the clock only on top of
redundancy that heals without a human; it says so in the `availability` it promises.

**Downtime budget** (arithmetic): over 30 days, `99%` = 7.2 hours, `99.9%` = 43.2 minutes, `99.95%` =
21.6 minutes; over a 28-day window `99.9%` = 40.3 minutes.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | know it is down before a user tells you; free |
| Tier 1 · first customers | 1 + 2 (error ratio and latency pages, disk and backup alerts as tickets) | `99%` gives hours per month: one person can answer a phone alert in time |
| Tier 2 · growth | 3 | `99.9%` leaves ~43 min/month: burn-rate alerts, self-healing redundancy plus business-hours response or a staffed rotation; budget decides release pace |
| Tier 3 · enterprise or regulated | 4 once real traffic flows; before launch, step 1's probe and step 2's thresholds | documented thresholds, audited response, incident classification and reporting (DORA, NIS2, contracts) |
| `ops` = 0 | 1 + 2 to the developers' phones, business hours promised | no rotation means no 24/7 promise |
| low traffic (`load` = `tiny`) | 1 + 2 with longer windows | one failed request is 10% of an hour's traffic at 10 req/h; use probes as synthetic traffic, longer windows, or a lower SLO |

## Move up when
- **Users report an outage before the alert does**: step 1 is missing or probes the wrong URL.
- **Real traffic every hour and a promised `99.9%`**: SLOs and burn-rate alerts (step 3).
- **More than a few pages a week, or a page acknowledged and not acted upon**: alert fatigue; review every
  page rule (Do not adopt) before adding any.
- **Deploys and reliability work fight for time**: an error budget policy makes the call (freeze changes
  while the budget is spent).
- **A contract names response times or an incident report deadline**: step 4 with a documented rotation.

## Do not adopt when
- **Paging on causes** (CPU 90%, one pod restart, a queue length): the SRE book asks for actionable,
  urgent, novel pages about symptoms. Send causes to a ticket or dashboard.
- **Pages to a shared chat channel only**: nobody owns them. Every alert has an owner and a channel
  (DOP36); a page reaches a phone.
- **A probe running on the same host or provider as the app**: it fails with it. Probe from outside.
- **Liveness checks that test dependencies** (Kubernetes): a database outage restarts every pod at once;
  the Kubernetes docs warn that wrong liveness probes cause cascading failures. Dependencies belong in
  readiness and in the external health check.
- **The load balancer's check on `/readyz` where the platform replaces what fails it**: ECS replaces tasks
  that fail the target group's check, so a database outage turns into every task restarting; and an ALB
  whose targets are all unhealthy routes to all of them anyway ("fails open"). Point the platform's check at
  `/livez` and the outside probe at `/readyz`.
- **SLO tooling at tier 0-1**: a probe and two thresholds cover it; an SLO without traffic and without a
  budget policy is a number nobody uses.
- **100% as a target**: it leaves no room for change (SRE workbook).

## Minimum good setup
**Health endpoints** (DOP28), the same names in every card: `/livez` (process only, for a liveness or
restart probe), `/readyz` (dependencies: DB ping with a short timeout, required queues; for readiness, the
load balancer and the external probe), and `/healthz` where the platform takes a single combined probe.
`/readyz` and `/healthz` answer 200 with `{"status":"ok","version":"<git sha>"}` only if the process can
serve, otherwise 503 with the failed check. None reveals secrets or internal hostnames. A service that already
has a health route (`/api/v1/utils/health-check/`, Spring `/actuator/health/liveness`) keeps it: the two
meanings matter, not the path; add only the one that is missing. Probe once or twice a
minute: the SRE book calls more than that unnecessary for `99.9%`.

**Silent failures** (DOP36): each cron job, backup and queue worker pings a dead man's switch on success
(`curl -fsS -m 10 --retry 3 https://hc-ping.com/<uuid>` at the end of the job); a missing ping alerts.
Prometheus setups add an always-firing `Watchdog` alert sent to such a switch, so a dead monitoring stack
is noticed.

**First SLO** (step 3), per the SRE workbook: availability SLI = good requests / valid requests, measured
at the load balancer or server (closest to users you can get); latency SLI = share of requests under a
threshold (e.g. 95% under 300 ms, illustrative). Window: 28 days rolling. Write the error budget policy
(what stops when the budget is spent) and get product to sign it.

**Burn-rate alerts** for a `99.9%` SLO (SRE workbook recommended starting values):
| Severity | Long window | Short window | Burn rate | Budget spent |
|---|---|---|---|---|
| page | 1 h | 5 min | 14.4 | 2% |
| page | 6 h | 30 min | 6 | 5% |
| ticket | 3 days | 6 h | 1 | 10% |
```yaml
# Prometheus rule, first row; Sloth or Pyrra generate all rows from a short SLO spec
- alert: ApiErrorBudgetBurnFast
  expr: |
    (sum(rate(http_requests_total{job="api",code=~"5.."}[1h])) / sum(rate(http_requests_total{job="api"}[1h]))) > (14.4 * 0.001)
    and
    (sum(rate(http_requests_total{job="api",code=~"5.."}[5m])) / sum(rate(http_requests_total{job="api"}[5m]))) > (14.4 * 0.001)
  labels: { severity: page }
  annotations: { summary: "API burning error budget 14x", runbook_url: "<link to the runbook>" }
```

**Routing** (Alertmanager; Grafana Alerting has the same concepts, defaults group_wait 30 s,
group_interval 5 min, repeat 4 h):
```yaml
route:
  receiver: chat
  group_by: [alertname, service]
  routes:
    - matchers: [severity="page"]
      receiver: pager          # phone: PagerDuty, Grafana IRM, ntfy, SMS
inhibit_rules:
  - source_matchers: [alertname="ServiceDown"]
    target_matchers: [severity="ticket"]
    equal: [service]
```
Every alert carries a `runbook_url` and an owner. Run Alertmanager replicas behind no load balancer:
Prometheus sends to all of them.

**Alert hygiene**: review pages monthly; delete or demote any rule that paged without action twice.

## Automate
- Probes and checks as code (Terraform providers, Uptime Kuma backups, Healthchecks API) so new services
  get them at deploy.
- SLO rules generated (`sloth generate -i slo.yml`, Pyrra) and tested in CI with `promtool test rules`;
  routing tested with `amtool config routes test --verify.receivers=pager severity=page`.
- Leave manual: the SLO target and budget policy (a product decision), silences during maintenance
  (with an expiry), and the decision to page.

## Where to look
- **In the repo**: health routes (`/healthz`, `/health`, `/livez`, `/readyz`, `/status`, `HEALTHCHECK` in
  Dockerfiles, `healthcheck:` in compose, `livenessProbe`/`readinessProbe`); alert rules (`*.rules.yml`,
  `alerts/*.yml`, `PrometheusRule`), `alertmanager.yml`, Grafana alerting provisioning; SLO specs
  (`slo*.yml` with `version: prometheus/v1` (Sloth), `ServiceLevelObjective` (Pyrra), `openslo` files);
  `hc-ping.com` or healthchecks URLs in cron scripts and systemd timers; IaC for probes and alarms
  (`uptimerobot_monitor`, `aws_cloudwatch_metric_alarm`, `google_monitoring_uptime_check_config`,
  `grafana_synthetic_monitoring_check`, `pagerduty_*`); runbooks (`runbooks/`, `docs/runbook*`).
- **Outside the repo** (read-only): `curl -fsS https://<host>/readyz` (or `/healthz`); the probe service's monitor list and
  last 30 days of uptime; `amtool alert query`, `amtool silence query`; Prometheus `/api/v1/rules` (rules
  loaded, last evaluation); the paging tool's on-call schedule and the last month of pages.

## Operate it
- **Flapping alert**: add `for:` duration or use burn rate with two windows; never just raise thresholds.
- **Alert storm in an outage**: grouping by service and an inhibition rule from the "down" alert; one page,
  not fifty.
- **The probe says up, users say down**: the health check misses a dependency or a region; add a probe that
  exercises a real journey (login, an API read).
- **Nobody answered a page**: the rotation or escalation is missing; add an escalation step to a second
  person after N minutes (illustrative: 15).
- **Budget exhausted**: apply the written policy (freeze risky deploys, reliability work first), review in
  the postmortem ([INC-POSTMORTEM](INC-POSTMORTEM.md)).

## Cost levers
- Probes and dead man's switches are nearly free (free tiers above); pay for 1-minute checks only when the
  downtime budget needs them (UptimeRobot Solo €9/month annual, 60 s interval).
- Alarms priced per metric (CloudWatch $0.10 per alarm metric-month): alert on a few SLIs, not every metric.
- Paging tools priced per responder: page a small rotation, send the rest to chat.
- The real cost is people's sleep: every page removed that needed no action is the cheapest reliability gain.

## Sources
- [Target group health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html) · AWS · all targets unhealthy: the ALB fails open (read 2026-12-05)
- [ECS services](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs_services.html) · AWS · the scheduler replaces tasks that fail the load balancer health check (read 2026-12-05)
- [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) · Google SRE book · symptoms vs causes, actionable pages, probe frequency (read 2026-12-04)
- [Being On-Call](https://sre.google/sre-book/being-on-call/) · Google SRE book · 8 on one site or 6 per site on two, 2 incidents per 12 h shift (read 2026-12-04)
- [Implementing SLOs](https://sre.google/workbook/implementing-slos/) · Google SRE workbook · SLI types, where to measure, 4-week window, error budget policy (read 2026-12-04)
- [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) · Google SRE workbook · multiwindow multi-burn-rate table, low-traffic options (read 2026-12-04)
- [Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/) · Prometheus · grouping, inhibition, silences, HA without load balancer (read 2026-12-04)
- [Group alert notifications](https://grafana.com/docs/grafana/latest/alerting/fundamentals/notifications/group-alert-notifications/) · Grafana Labs · group_wait/interval/repeat defaults (read 2026-12-04)
- [Liveness, readiness and startup probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) · Kubernetes · liveness caution, readiness purpose (read 2026-12-04)
- [blackbox_exporter](https://github.com/prometheus/blackbox_exporter) · Prometheus · HTTP, TCP, DNS, ICMP, gRPC probes (read 2026-12-04)
- [Uptime Kuma](https://github.com/louislam/uptime-kuma) · open source (MIT) · self-hosted probes and 90+ notification services (read 2026-12-04)
- [Healthchecks](https://github.com/healthchecks/healthchecks) · open source (BSD-3) · cron and job dead man's switch, self-hostable (read 2026-12-04)
- [Healthchecks.io pricing](https://healthchecks.io/pricing/) · Healthchecks.io · free 20 checks (read 2026-12-04)
- [UptimeRobot pricing](https://uptimerobot.com/pricing/) · UptimeRobot · Free 50 monitors at 5 min, commercial use allowed, Solo 60 s (read 2026-12-05)
- [UptimeRobot terms](https://uptimerobot.com/terms/) · UptimeRobot · available for any use, including commercial, under the Fair Use Policy (read 2026-12-05)
- [Sloth](https://github.com/slok/sloth) · open source (Apache-2.0) · SLO spec to Prometheus recording and burn-rate rules (read 2026-12-04)
- [Pyrra](https://github.com/pyrra-dev/pyrra) · open source (Apache-2.0) · SLO rules, UI, Kubernetes or filesystem mode (read 2026-12-04)
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) · AWS · alarm price and free tier (read 2026-12-04)
- [Alertmanager repository (amtool)](https://github.com/prometheus/alertmanager) · Prometheus · `amtool alert query`, `config routes test` (read 2026-12-04)
