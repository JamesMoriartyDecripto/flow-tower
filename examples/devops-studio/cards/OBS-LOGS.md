# OBS-LOGS · Where do our logs go, what goes in them, and how long do we keep them?

- **Area**: observability
- **Owner**: observability
- **Related checks**: DOP29, DOP35 (and DOP14: the running revision appears in the logs)
- **Last checked**: 2026-12-04

## Short answer
Log one JSON object per line to stdout, with a request id on every line and secrets and personal data
redacted before the line is written. Let the host keep it (journald or the Docker log driver, with rotation
set) and read it with `journalctl` or `docker logs`: that is enough for one server. Ship logs to a central
store (a managed free tier first, Loki or a cloud log service next) when there is more than one host, when
logs must survive the host, or when someone must search them without SSH access. Full-text indexing (ELK or
OpenSearch) and SaaS log suites pay off only at enterprise scale or for security monitoring. Retention is set
by law and contract (`regulated`), never left at the default: several defaults keep logs forever.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · host logs | stdout to journald (systemd unit) or Docker `json-file`/`local` with rotation; PaaS built-in log view | one host, tier 0-1, logs only for debugging | 0 (disk) | anyone with Linux basics | an hour |
| 2 · managed store, free tier | an agent (Grafana Alloy, Fluent Bit, Vector, the cloud agent) ships to Grafana Cloud Logs, CloudWatch Logs, Google Cloud Logging, or the PaaS log drain | 2+ hosts, logs must survive the host, search without SSH | 0 under the free tier (Grafana Cloud: 50 GB/month, 14 days; CloudWatch: 5 GB/month shared) | one developer part-time | a day |
| 3 · self-run Loki | Loki (labels index, chunks in object storage) + Grafana + Alloy | log volume over the free tier, data must stay on own infrastructure, team already runs Grafana | one small VM + object storage; tens of EUR | someone who runs Linux services and upgrades them | days |
| 4 · full-text index | Elasticsearch/ELK or OpenSearch, or a SaaS suite (Datadog Log Management and similar) | security monitoring (SIEM), many teams searching arbitrary text, enterprise audit | hundreds to thousands per month; SaaS priced per GB and per indexed event | a platform team, or a vendor contract | weeks |

Notes on the steps:
- Step 1 to 2 is the usual move. Step 3 is an alternative to 2, not above it: pick it for cost or data
  location, not for features.
- Promtail, the old Loki shipper, is end of life since 2026-03-02: ship with Grafana Alloy or another client.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | stdout plus rotation; spend the time on the request id and redaction, they are hard to add later |
| Tier 1 · first customers | 1 on one host or the PaaS log view, 2 on more; error tracking (below) | logs must survive the loss of a host you will rebuild; a free tier covers small volumes |
| Tier 2 · growth | 2 or 3 | central search across services, logs joined with traces by `trace_id`, retention set per stream |
| Tier 3 · enterprise or regulated | 3 or 4, plus a separate audit/security log | access to logs restricted and logged, tamper evidence, retention by law; often a SIEM |
| `ops` = 0 | 1, then 2 (managed) | never self-run a log cluster nobody owns |
| `data` = `personal` or `sensitive` | any step, with redaction at the source and short retention | the log store becomes a copy of the data: same access rules, same location rules |
| `regulated` = PCI DSS | 3 or 4 | audit trail retention (12 months, the last 3 immediately available, Req. 10.5.1: to verify against the standard text) |

## Move up when
- **More than one host or container replica** serves traffic: go to step 2 (logs are scattered and lost
  with the host).
- **Someone runs `ssh` to read logs during incidents more than once a month**, or support staff need logs:
  step 2.
- **The managed bill for logs passes the compute bill** of the app, or volume passes the free tier for two
  months: cut volume first (Cost levers), then consider step 3.
- **Security monitoring is a contract or audit term** (SOC 2, PCI DSS, DORA): add a separate security log
  stream with restricted access and longer retention; step 4 (SIEM) if the auditor asks for correlation rules.

## Do not adopt when
- **ELK or OpenSearch for one app and one team**: a JVM cluster that needs memory, shards and upgrades. Use
  step 2 or Loki; search by labels plus a line filter is enough for debugging.
- **Loki with `request_id`, `user_id` or `trace_id` as labels**: every value becomes a stream and the index
  explodes. Keep them in the line (or structured metadata) and filter.
- **Debug level in production by default**: volume (and cost) multiplies; turn it on per request or for
  minutes, behind a flag.
- **Logs as the metrics system**: counting errors by scanning logs is slow and expensive; emit a counter
  ([OBS-METRICS](OBS-METRICS.md)) and keep logs for the details.

## Minimum good setup
**What every line carries** (JSON, one object per line, to stdout):
`time` (UTC, RFC 3339), `level`, `msg`, `service`, `version` (commit or tag, DOP14), `request_id`,
`trace_id` when tracing is on, and for access lines `method`, `route` (the template, not the raw path),
`status`, `duration_ms`. An opaque user or tenant id only when needed, never an email.

**Request id** (DOP29): read `X-Request-Id` only from a trusted proxy, otherwise generate one (a UUID);
put it in the log context for the whole request, return it in the response header, pass it to outgoing
calls. With OpenTelemetry the W3C `traceparent` header does this job ([OBS-TRACING](OBS-TRACING.md)); log its `trace_id`.

**Redaction** (DOP29): never log passwords, tokens, session ids, connection strings, keys, card data or
health data (OWASP list in Sources). Redact in the logger, not in the pipeline, so the secret never
leaves the process. Example with pino (Node):
```js
const logger = pino({ redact: { paths: ['req.headers.authorization', 'req.headers.cookie',
  'password', '*.token', 'card.number'], censor: '[Redacted]' } })
```
Equivalents: structlog processors (Python), Logback masking (Java), `slog.HandlerOptions.ReplaceAttr` (Go).
Strip query strings from access logs if they can carry tokens. Structured output also blocks log injection
(CR/LF in user input forging lines).

**Rotation and bounds** (DOP35). Dangerous defaults, each one seen in practice:
- Docker `json-file` does **not** rotate by default (`max-size` is unlimited). Set it in
  `/etc/docker/daemon.json` (applies only to containers created after a daemon restart):
  ```json
  { "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
  ```
  or per service in compose: `logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }`.
- journald keeps logs in memory only (lost at reboot) unless `/var/log/journal` exists (`Storage=auto`);
  its disk cap defaults to 10% of the file system, at most 4 GB, with no age limit. Set it:
  ```ini
  # /etc/systemd/journald.conf.d/retention.conf
  [Journal]
  Storage=persistent
  SystemMaxUse=2G
  MaxRetentionSec=30day
  ```
- Files written by the app: a `logrotate` rule (`daily`, `rotate 14`, `compress`, `copytruncate` or a
  reopen signal), or better, write to stdout.
- Loki keeps logs **forever** unless the compactor has `retention_enabled: true` and a `retention_period`.
- CloudWatch log groups default to **never expire**; set `retentionInDays` per group (or an account-level
  retention policy). Google Cloud Logging `_Default` keeps 30 days (configurable), `_Required` 400 days.

**Retention** (illustrative defaults, overridden by `regulated` and contracts): application logs 14-30 days,
access logs 30-90 days, security and audit events as long as the frame requires and no longer (OWASP:
don't destroy before, don't keep after). Personal data in logs follows the same storage limits as the
database.

**Error tracking** (Sentry, or a similar service or its self-hosted form), often the first signal of a bad
deploy for a small team; worth adding from tier 1. Sentry Developer (free) is 1 user and 5k errors with 30-day
lookback; a second developer needs Team ($26-29/month, 50k errors).
- Tag every event with the release (`release` = the deployed commit or tag, `SENTRY_RELEASE` in the
  environment) and the environment, so a new error is tied to the deploy that brought it (DOP14).
- Same redaction rules as the logs: limit what the SDK collects (`dataCollection` in JavaScript,
  `data_collection` in Python; `sendDefaultPii` / `send_default_pii` in older SDKs). Passing a data-collection
  setting switches to more permissive defaults (user, request bodies), and sentry-python 3.x no longer scrubs
  stack-frame locals: set each category you need and nothing else. Strip anything left in `beforeSend`
  (`before_send`); keep the server-side
  scrubbing (on by default: passwords, tokens, card-like numbers) and add your own field names.
- Alert on a **new** issue and on a resolved issue that comes back, routed like other alerts
  ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)); not on every event.

## Automate
- Step 1: rotation settings in the provisioning (Ansible, cloud-init, IaC), not edited by hand.
- Step 2-3: the shipping agent config in the repo; retention set in IaC (log group `retention_in_days`,
  Loki `retention_period`) so no new stream is created with "forever".
- In CI: a test that logs a request with an `Authorization` header and fails if the value appears in output.
- Leave manual: changing the log level in production (a deliberate, time-boxed act) and access grants to
  security logs.

## Where to look
- **In the repo**: logger libraries in manifests (`pino`, `winston`, `bunyan`, `structlog`, `loguru`,
  `logback`, `log4j2`, `zap`, `zerolog`, `slog`, `serilog`); a request id middleware (`request-id`,
  `X-Request-Id`, `correlation`); `redact` or masking config; `daemon.json`; compose `logging:` keys;
  `journald.conf.d/*.conf`; `logrotate.d/*`; shipper configs (`*.alloy`, `config.alloy`, `promtail*.yaml`
  (EOL), `fluent-bit.conf`, `fluent-bit.yaml`, `vector.yaml`, `vector.toml`, `filebeat.yml`,
  `otel-collector*.yaml` with a `logs` pipeline); Loki config (`loki*.yaml`, `retention_period`); IaC
  `aws_cloudwatch_log_group` without `retention_in_days`, `google_logging_project_bucket_config`.
- **Outside the repo** (read-only): `journalctl --disk-usage`; `ls -d /var/log/journal`;
  `docker inspect --format '{{.HostConfig.LogConfig}}' <container>`; `du -sh /var/lib/docker/containers`;
  `aws logs describe-log-groups --query 'logGroups[?retentionInDays==null].logGroupName'`;
  `gcloud logging buckets list`; `logcli series --analyze-labels '{}'` on Loki.

## Operate it
- **Disk full from logs** (the app stops writing, the database crashes): `df -h`, `journalctl --disk-usage`,
  `du` on the Docker containers dir; vacuum (`journalctl --vacuum-size=1G`), set rotation, then find the
  noisy logger.
- **A secret or personal data found in logs**: treat it as an incident: rotate the secret, delete or expire
  the affected streams where the store allows (Google Cloud Logging deletes a whole log or bucket, not single
  entries: shorten the bucket's retention or delete the log, after saving what the incident needs), fix the redaction, check who had access ([SEC-ACCESS](SEC-ACCESS.md)).
- **Logs missing after a reboot or redeploy**: volatile journald or container logs removed with the
  container: enable persistent storage or ship them (step 2).
- **Shipper falls behind or drops lines**: the agent's own metrics (queue, retries); journald rate limiting
  (default 10000 messages per 30 s per service) drops bursts, visible as "Suppressed N messages".
- **Loki slow or out of memory**: too many streams; `logcli series --analyze-labels` shows the label to drop.

## Cost levers
- Volume is the bill: managed services charge per GB ingested (CloudWatch $0.50/GB standard, $0.25/GB
  Infrequent Access; Grafana Cloud Pro $0.05 processing + $0.40 write + $0.10 retention per GB; Datadog $0.10
  per GB ingested plus $1.70 per million events indexed, annual billing). Worked example, illustrative:
  1 GB/day is about 30 GB/month: about $15 of CloudWatch ingestion, inside the Grafana Cloud free tier, and on
  Datadog about $3 ingestion plus about $51 indexing if all ~30 million 1 KB events are indexed.
- Cut volume without losing signal: drop health-check and static-asset access lines, sample successful
  access lines at high traffic (keep all errors), log at `info` not `debug`, avoid logging full payloads.
- Index less: in SaaS suites ingest everything but index only errors and security events; archive the rest
  to object storage.
- Shorter retention for debug streams, longer only for audit streams.

## Sources
- [Log buckets](https://docs.cloud.google.com/logging/docs/buckets) · Google Cloud · retention per bucket, deleting logs and buckets (read 2026-12-05)
- [Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) · OWASP · what to log, what never to log, injection, protection, retention (read 2026-12-04)
- [JSON File logging driver](https://docs.docker.com/engine/logging/drivers/json-file/) · Docker · no rotation by default, `max-size`/`max-file`, applies to new containers only (read 2026-12-04)
- [journald.conf](https://www.freedesktop.org/software/systemd/man/latest/journald.conf.html) · systemd · `Storage=auto`, 10%/4 GB cap, no age limit, rate limit defaults (read 2026-12-04)
- [Label best practices](https://grafana.com/docs/loki/latest/get-started/labels/bp-labels/) · Grafana Labs · bounded labels, ids in the line, stream limits (read 2026-12-04)
- [Log retention](https://grafana.com/docs/loki/latest/operations/storage/retention/) · Grafana Labs · Loki keeps logs forever unless retention is enabled (read 2026-12-04)
- [Promtail agent](https://grafana.com/docs/loki/latest/send-data/promtail/) · Grafana Labs · Promtail EOL 2026-03-02, move to Alloy (read 2026-12-04)
- [Grafana Alloy](https://grafana.com/docs/alloy/latest/) · Grafana Labs · OTel Collector distribution for logs, metrics, traces (read 2026-12-04)
- [Working with log groups](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html) · AWS · default retention never expires, account-level policies (read 2026-12-04)
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) · AWS · free tier and per-GB ingestion (worked-example figures, us-east-1) (read 2026-12-04)
- [Cloud Logging quotas and limits](https://docs.cloud.google.com/logging/quotas) · Google Cloud · `_Default` 30 days, `_Required` 400 days (read 2026-12-04)
- [Grafana Cloud pricing](https://grafana.com/pricing/) · Grafana Labs · free tier 50 GB logs/14 days, Pro per-GB prices (read 2026-12-04)
- [Datadog pricing](https://www.datadoghq.com/pricing/) · Datadog · log ingestion and indexing prices (read 2026-12-04)
- [Sentry pricing](https://sentry.io/pricing/) · Sentry · Developer plan 1 user, 5k errors, 30-day lookback; Team $26 annual or $29 monthly, 50k errors (read 2026-12-05)
- [Releases](https://docs.sentry.io/product/releases/) · Sentry · regressions and suspect commits per release (read 2026-12-04)
- [Configuration options (Node)](https://docs.sentry.io/platforms/javascript/guides/node/configuration/options/) · Sentry · `release`, `environment`, `dataCollection` and deprecated `sendDefaultPii`, `beforeSend` (read 2026-12-04)
- [Data collected (Python)](https://docs.sentry.io/platforms/python/data-management/data-collected/) · Sentry · `data_collection` defaults, `send_default_pii` removal in 3.0 (read 2026-12-05)
- [Migration 2.x to 3.x (Python)](https://docs.sentry.io/platforms/python/migration/2.x-to-3.x) · Sentry · permissive defaults, locals no longer scrubbed (read 2026-12-05)
- [Server-side data scrubbing](https://docs.sentry.io/security-legal-pii/scrubbing/server-side-scrubbing/) · Sentry · on by default, fields scrubbed (read 2026-12-04)
- [Alert types](https://docs.sentry.io/product/alerts/alert-types/) · Sentry · alerts on new and regressed issues (read 2026-12-04)
- [Redaction](https://raw.githubusercontent.com/pinojs/pino/main/docs/redaction.md) · pino · `redact` paths, `censor`, `remove` (read 2026-12-04)
