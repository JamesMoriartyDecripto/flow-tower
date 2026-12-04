# OBS-METRICS · What do we measure, and where do the metrics live?

- **Area**: observability
- **Owner**: observability
- **Related checks**: DOP30 (SLIs need these metrics), DOP36 (silent failures); DOP28 (health route and outside probe) is in [OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)
- **Last checked**: 2026-12-04

## Short answer
Measure what users feel first: request rate, errors and duration per route (RED, the golden signals), then
host and dependency saturation (USE). For a small team the platform's built-in metrics plus one app
histogram are enough; send them to a managed backend with a free tier (Grafana Cloud, the cloud provider's
monitoring) rather than running Prometheus yourself. Self-run Prometheus and Grafana when the data must stay
inside, the team already runs Linux services well, or managed series cost more than a VM. Datadog-like
per-host SaaS fits when nobody wants to run anything and the budget is `>10k`. Label cardinality, not the
number of metrics, decides the bill.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · built-in | PaaS or cloud provider metrics (CPU, memory, requests, 5xx at the load balancer), an external uptime probe ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)) | tier 0-1, one service, `ops` = 0 | 0 (CloudWatch: 3 custom dashboards free; default service metrics, free tier to verify per service) | none beyond the app team | an hour |
| 2 · app metrics, managed | app exposes RED metrics (Prometheus client or OpenTelemetry SDK) + node_exporter; Grafana Alloy or the OTel Collector pushes to Grafana Cloud or a managed Prometheus | tier 1-2, real traffic, SLOs coming | 0 under 10k active series (Grafana Cloud free, 14 days); Pro $19 platform fee + $6.50 per 1k series | one developer part-time | a day or two |
| 2b · app metrics, self-run | Prometheus + Grafana + node_exporter (+ Alertmanager) on a small VM, not the app host | data must stay inside, `skills` include Linux ops, series volume high | one small VM; tens of EUR | someone who patches and backs up a service | days |
| 3 · HA and long-term | two Prometheus replicas + long-term store (Thanos, Grafana Mimir, VictoriaMetrics) or a managed Prometheus service | tier 2-3, months of history, many clusters or teams | hundreds per month | a platform team | weeks |
| 4 · all-in-one SaaS | Datadog-like agents per host (infrastructure $15/host/month annual, $18 on demand; APM $31/host; 100 custom metrics per host included) | enterprise, `ops` small but budget large, one vendor wanted | grows with hosts and custom metrics | vendor admin | days, then ongoing cost control |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | built-in metrics and an uptime probe; no app instrumentation yet |
| Tier 1 · first customers | 1, plus one duration histogram per route at step 2 | enough to define the first SLI ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)); free tier covers it |
| Tier 2 · growth | 2 (or 2b) | RED per service, USE per host, SLO and burn-rate rules, dashboards in the repo |
| Tier 3 · enterprise or regulated | 3 or 4 | HA collection, long retention for capacity and audit, access control on dashboards |
| `ops` = 0 | 1 then 2 (managed) | a self-run Prometheus nobody upgrades fails silently |
| `cloud` set, `lock-in` = fine | the provider's monitoring at step 1-2 | already collected, billed with the rest |
| `lock-in` = avoid | 2 with OpenTelemetry or Prometheus exposition | instrument once, switch backends by config |

## Move up when
- **There is traffic someone pays for** (`load` above `tiny`, tier 1): add the app duration histogram and
  error counter (step 2): built-in load balancer metrics cannot split by route.
- **Active series pass the free tier** (10k on Grafana Cloud) for two months: first cut labels (Cost
  levers); if still above, compare the managed bill with a VM running 2b.
- **More than about 15 days of history is needed** (capacity planning, quarterly SLO reports): Prometheus
  keeps 15 days by default and its local storage is not replicated: step 3 or managed.
- **A Prometheus outage hid an incident**, or `availability` is `99.95%+`: two replicas (step 3).
- **More than one cluster or team** must be queried together: a global view (Thanos, Mimir, managed).

## Do not adopt when
- **Prometheus on the same host as the only app instance**: it dies with the host it watches. Put it
  elsewhere, or use a managed backend.
- **Labels from unbounded values** (`user_id`, `email`, raw URL path, request id): each value is a new time
  series. Use the route template and status class.
- **Datadog-like per-host SaaS for a `<1k` budget**: per-host, APM, log and custom-metric charges add up;
  a free managed tier covers tier 0-1.
- **Thanos or Mimir for one Prometheus**: raise retention and back up the volume instead.
- **Dashboards before alerts**: nobody watches a dashboard at 3 a.m.; alert on symptoms first
  ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)), add dashboards for diagnosis.

## Minimum good setup
**What to measure** (Google SRE golden signals; RED for services, USE for resources):
| Layer | Metrics | Source |
|---|---|---|
| Each HTTP service (RED) | request rate, errors (5xx and timeouts), duration histogram, per route template and status class | app: OTel `http.server.request.duration` (histogram, seconds, stable) or a Prometheus histogram |
| Each host (USE) | CPU, memory, disk space and I/O, network: utilization, saturation (load, swap, queue), errors | node_exporter (port 9100) or the cloud agent |
| Dependencies | DB connection pool in use/max, query duration, queue depth and age, cache hit ratio | DB exporter (postgres_exporter, mysqld_exporter), client library metrics |
| Batch jobs and backups | time of last success | a gauge via the node_exporter textfile collector or Pushgateway; or a dead man's switch ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)) |
| Releases | the running version as a label on a `build_info` gauge | app |

Measure latency of successful and failed requests separately (a fast error hides in an average). Use base
units (seconds, bytes, ratio 0-1). Most metrics should have no labels; keep each label under 10 values.

**Cardinality arithmetic** (illustrative): a classic histogram with 14 buckets is 17 series per label set
(buckets, +Inf, sum, count). 20 routes x 3 methods x 6 status codes x 17 = 6,120 series per instance;
three instances = 18,360 series, above the 10k free tier; on Grafana Cloud Pro, whose $19 fee includes 10k
series, about 8.4k x $6.50 + $19 ≈ $73/month. Status class (2xx/4xx/5xx) instead of code and dropping `method` bring it to about 3,000.

**Self-run disk** (2b): Prometheus needs `retention seconds x samples per second x 1-2 bytes`. 10k series
scraped every 15 s for 15 days is about 667 samples/s x 1.3M s x 1.5 B, roughly 1.3 GB (illustrative).

**Minimal Prometheus scrape config** (2b):
```yaml
global: { scrape_interval: 30s }
scrape_configs:
  - job_name: api
    static_configs: [{ targets: ['192.0.2.10:8080'] }]   # app /metrics
  - job_name: node
    static_configs: [{ targets: ['192.0.2.10:9100'] }]   # node_exporter
```
Start with `--storage.tsdb.retention.time=30d` and a `--storage.tsdb.retention.size` below the disk.
Never expose `/metrics`, Prometheus or Grafana to the internet without auth; replace Grafana's initial
admin login before anything else.

**Dashboards worth having** (stored as JSON or Grafonnet in the repo, provisioned): (1) service overview:
RED per route with deploy annotations; (2) hosts: USE per machine; (3) dependencies: DB pool, queue age;
(4) SLO: SLI, budget left, burn rate ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)). Community node_exporter dashboards are a fine start.

## Automate
- Scrape configs, recording and alert rules, and dashboards in the repo, provisioned by the deploy.
- CI: `promtool check config prometheus.yml`, `promtool check rules rules/*.yml`, `promtool test rules`
  for alert tests; `pint` lints rules against a live Prometheus.
- New services get RED metrics from a shared middleware or OTel zero-code instrumentation, not by hand.
- Leave manual: adding a label with more than ~10 values (a review decision), dashboard layout tweaks.

## Where to look
- **In the repo**: client libraries (`prom-client`, `prometheus_client`, `micrometer-registry-prometheus`,
  `prometheus/client_golang`, `@opentelemetry/sdk-metrics`, `opentelemetry-sdk`); a `/metrics` route;
  `prometheus.yml`, `rules/*.yml`, `*.rules.yml`, `alertmanager.yml`; Grafana provisioning
  (`grafana/provisioning/**`, `dashboards/*.json`, `*.jsonnet`, `*.libsonnet`); `config.alloy`,
  `otel-collector*.yaml`; compose services named `prometheus`, `grafana`, `node-exporter`, `cadvisor`,
  `victoriametrics`; Helm `kube-prometheus-stack`; `ServiceMonitor`/`PodMonitor` manifests; `datadog.yaml`,
  `DD_API_KEY` references (name only); IaC `aws_cloudwatch_dashboard`, `aws_cloudwatch_metric_alarm`.
- **Outside the repo** (read-only): `curl -s localhost:9100/metrics | head`; Prometheus `/api/v1/targets`
  (all up?), `/api/v1/status/tsdb` (top series by metric and label); `promtool tsdb analyze <dir>`;
  Grafana Cloud usage dashboard (active series); `aws cloudwatch list-metrics --namespace <ns>`.

## Operate it
- **Target down or scrape failing**: `up == 0` alert on every job; check the target port and firewall.
- **Series explosion** (memory spike, bill jump): `/api/v1/status/tsdb` names the metric and label; drop it
  with `metric_relabel_configs` now, fix the code next.
- **Prometheus disk full**: set retention by size below the disk, alert on free space of the Prometheus volume.
- **Monitoring is down and nobody noticed**: a watchdog alert that always fires, routed to a dead man's
  switch outside the stack ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)).
- **Graphs disagree with users**: server-side metrics miss load balancer and network failures; compare with
  the load balancer's metrics and the external probe.

## Cost levers
- Managed backends bill active series (Grafana Cloud $6.50 per 1k on Pro) or per host and custom metric
  (Datadog 100 custom metrics per host included; CloudWatch $0.30 per custom metric-month for the first
  10,000): cut labels and histogram buckets before anything else.
- Drop unused exporter metrics at scrape time (`metric_relabel_configs` with `action: drop`).
- Scrape every 30-60 s instead of 15 s where minute resolution is enough (halves or quarters samples).
- Downsample or shorten retention for raw data; keep recording rules (SLI ratios) longer.

## Sources
- [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) · Google SRE book · four golden signals, symptoms over causes (read 2026-12-04)
- [The USE Method](https://www.brendangregg.com/usemethod.html) · Brendan Gregg · utilization, saturation, errors per resource (read 2026-12-04)
- [The RED Method](https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/) · Grafana Labs blog (Tom Wilkie, first-hand) · rate, errors, duration per service (read 2026-12-04)
- [Instrumentation](https://prometheus.io/docs/practices/instrumentation/) · Prometheus · cardinality under 10, online-serving metrics, batch last success (read 2026-12-04)
- [Metric and label naming](https://prometheus.io/docs/practices/naming/) · Prometheus · base units, no unbounded labels (read 2026-12-04)
- [Storage](https://prometheus.io/docs/prometheus/latest/storage/) · Prometheus · 15d default retention, 1-2 bytes/sample, not replicated (read 2026-12-04)
- [promtool](https://prometheus.io/docs/prometheus/latest/command-line/promtool/) · Prometheus · check config/rules, test rules, tsdb analyze (read 2026-12-04)
- [node_exporter](https://github.com/prometheus/node_exporter) · Prometheus · host metrics, port 9100, textfile collector, Docker caveats (read 2026-12-04)
- [HTTP metrics semantic conventions](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/) · OpenTelemetry · `http.server.request.duration`, buckets, low-cardinality `http.route` (read 2026-12-04)
- [Grafana Cloud pricing](https://grafana.com/pricing/) · Grafana Labs · 10k series free, $19 Pro fee including 10k series, $6.50 per 1k above (read 2026-12-04)
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) · AWS · custom metrics, alarms, dashboards free tier (read 2026-12-04)
- [Datadog pricing](https://www.datadoghq.com/pricing/) · Datadog · per-host infrastructure and APM prices, custom metrics included (read 2026-12-04)
- [pint](https://github.com/cloudflare/pint) · Cloudflare · Prometheus rule linter (read 2026-12-04)
