# OBS-TRACING · Do we need distributed tracing, and how do we start with OpenTelemetry?

- **Area**: observability
- **Owner**: observability
- **Related checks**: DOP29 (the trace id is the request id across services), DOP30 (latency SLIs)
- **Last checked**: 2026-12-04

## Short answer
One service with a database does not need tracing: a request id in the logs and a duration histogram
answer the same questions. Tracing pays off when a user request crosses three or more services or a queue,
or when a single service makes many outbound calls and nobody can say where the time goes. Start with
OpenTelemetry zero-code instrumentation and send spans straight to a managed backend with a free tier;
add a Collector when there are several services or a need to redact, batch or switch backends. Do not
sample until you send about a thousand traces per second (OpenTelemetry guidance); then sample at the head,
and add tail sampling only with a team that can run it.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 0 · no tracing | request id in every log line ([OBS-LOGS](OBS-LOGS.md)), duration histogram per route ([OBS-METRICS](OBS-METRICS.md)) | one service, tier 0-1 | 0 | none | done with logging |
| 1 · zero-code to a backend | OTel auto-instrumentation (Java agent, Node/Python/.NET packages, Go eBPF) exporting OTLP straight to Grafana Cloud Traces, Honeycomb, a cloud trace service, or Jaeger all-in-one for dev | 2-5 services, unexplained latency, tier 1-2 | 0 inside free tiers (Grafana Cloud: 50 GB traces/month, 14 days; Honeycomb: 20M events/month) | one developer | a day |
| 2 · Collector and self-run backend | OTel Collector (agent per host or gateway) with batching, redaction, head sampling; Grafana Tempo (object storage) or Jaeger v2 (Elasticsearch/OpenSearch, Cassandra, ClickHouse, Badger) | tier 2, many services, data must stay inside, or backend independence | object storage + one VM; tens to hundreds | someone who runs the Collector and backend | days to weeks |
| 3 · tail sampling and correlation | Collector gateway tier with the tail sampling processor (keep errors and slow traces), trace-to-logs and trace-to-metrics links, span metrics | high volume (~1,000+ traces/s), many teams, SLO debugging | stateful Collector nodes; hundreds+ | platform team | weeks |
| 4 · APM SaaS | Datadog-like APM ($31 per host per month annual, $36 on demand) | enterprise wanting one vendor | per host | vendor admin | days |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 0 | one process; a request id is enough |
| Tier 1 · first customers | 0, or 1 if there are already 3+ services or a queue | a free tier and zero-code instrumentation cost a day |
| Tier 2 · growth | 1, then 2 | several services and teams; traces show which one is slow; Collector for redaction and routing |
| Tier 3 · enterprise or regulated | 2 or 3 (or 4) | spans hold request data: same redaction and data-location rules as logs |
| `ops` = 0 | 1 with a managed backend | no Collector cluster to run |
| `data` = `personal` or `sensitive` | 2 (Collector redaction) | attribute values (URLs, headers, SQL) can carry personal data; scrub before export |
| serverless or managed platform | 1 with the provider's tracing (X-Ray, Cloud Trace) or OTLP | agents and sidecars are often not possible |

## Move up when
- **A request touches 3 or more services or a queue** and an incident took over an hour to localize:
  step 1 (engineering judgement threshold; illustrative).
- **p99 latency is over the SLO for two weeks** and per-route metrics do not show which call is slow:
  step 1 on the slow path.
- **More than one backend or redaction rules are needed**, or more than ~5 services each hold an exporter
  config: add the Collector (step 2).
- **Over ~1,000 traces per second, most of them healthy**: head sampling with `parentbased_traceidratio`;
  tail sampling (step 3) only if errors and slow requests must all be kept and someone can run stateful
  Collector nodes.
- **Free tier exceeded for two months**: compare sampling against a self-run Tempo on object storage.

## Do not adopt when
- **One monolith and a database**: tracing adds an SDK, a backend and a bill for answers the logs already
  give. Add the request id and a per-route histogram instead.
- **Sampling at tens of traces per second or less**: OpenTelemetry advises not to sample at that volume;
  you lose the rare error trace for little saving.
- **Tail sampling without a platform team**: it must be stateful, hold whole traces in memory and may need
  many nodes; head sampling plus error logs is the cheaper option.
- **Manual spans everywhere before auto-instrumentation runs**: start with the libraries (HTTP, DB, queue),
  add manual spans only on the paths an incident proved obscure.

## Minimum good setup
**Instrument first** (in this order): inbound HTTP/gRPC server, outbound HTTP clients, database client,
queue producer and consumer (propagate context in message headers), then the one or two business functions
that incidents pointed at. Zero-code instrumentation covers libraries, not your own code.

**Propagation**: W3C Trace Context (`traceparent: 00-<32 hex trace id>-<16 hex parent id>-<flags>`), the
OpenTelemetry default; make every proxy and gateway pass it through. Log the `trace_id` on each line so a
log line opens its trace.

**Configuration by environment** (no code change; names from the OTel SDK spec and semantic conventions):
```bash
OTEL_SERVICE_NAME=api
OTEL_RESOURCE_ATTRIBUTES=service.version=${GIT_SHA},deployment.environment.name=production
OTEL_EXPORTER_OTLP_ENDPOINT=https://<backend-or-collector>:4318   # endpoint and auth header from the backend
OTEL_TRACES_SAMPLER=parentbased_traceidratio                        # default is parentbased_always_on
OTEL_TRACES_SAMPLER_ARG=1.0                                          # keep all until volume says otherwise
```
`parentbased_*` keeps the caller's decision so traces are not cut in the middle.

**Collector** (step 2), minimal pipeline: `otlp` receiver, `memory_limiter` and `batch` processors, an
attributes or `transform` processor that deletes or hashes sensitive attributes (`http.request.header.authorization`,
query strings, `db.statement` with literals), one exporter. Run it beside the services (agent) and give
services `localhost` as endpoint. Dangerous default: spans can carry full URLs and SQL; review a sample of
exported attributes before production.

**Backend choice**: managed free tier for steps 1; Tempo when object storage is cheap and Grafana is already
the UI (monolithic mode needs no Kafka); Jaeger v2 when a search store (OpenSearch, Cassandra, ClickHouse)
already runs. Keep traces 7-14 days (illustrative): they serve debugging, not audit.

## Automate
- SDK and agent added in the base image or the service template, configured only by `OTEL_*` variables set
  by the deploy (version and environment filled in automatically).
- Collector config in the repo, validated in CI (`otelcol validate --config=<file>`, with the matching
  Collector binary: to verify per distribution).
- Leave manual: sampling ratios and tail rules (reviewed against cost and missed incidents), manual spans.

## Where to look
- **In the repo**: `@opentelemetry/*` (`sdk-node`, `auto-instrumentations-node`), `opentelemetry-distro`,
  `opentelemetry-instrument` in a start command, `opentelemetry-javaagent.jar` / `-javaagent:`,
  `go.opentelemetry.io/otel`, `OpenTelemetry.*` NuGet packages; `OTEL_` variables in env files, compose or
  manifests; `otel-collector*.yaml`, `otelcol*.yaml`, `config.alloy`; `tempo*.yaml`, `jaeger*` services;
  vendor tracers (`dd-trace`, `newrelic`, `elastic-apm`, `@sentry/*` with tracing, `aws-xray-sdk`);
  `traceparent` handling in proxies (nginx, Envoy, Traefik tracing blocks).
- **Outside the repo** (read-only): the backend's service map (which services report spans); one trace of a
  real request end to end; the Collector's own metrics (`otelcol_exporter_send_failed_spans`,
  `otelcol_processor_refused_spans`: names to verify per version); backend usage page (GB or events per month).

## Operate it
- **Broken traces** (spans of one request in separate traces): a proxy, queue or thread pool drops the
  context; check `traceparent` at each hop.
- **Missing spans after a deploy**: the agent was not loaded (start command lost `-javaagent` or
  `--require`); alert on spans received per service dropping to zero.
- **Collector out of memory or dropping data**: `memory_limiter` set, queue metrics watched; scale the
  gateway or lower sampling.
- **Sensitive data found in spans**: same response as logs ([OBS-LOGS](OBS-LOGS.md)); add the attribute to the
  Collector's delete list and expire the data in the backend.
- **Bill spike**: a new high-volume endpoint (health checks, polling) traced at 100%; exclude health routes
  from instrumentation or sample them out.

## Cost levers
- Volume = spans x size: exclude health checks and static assets, drop noisy internal spans, trim large
  attributes.
- Head sampling (`parentbased_traceidratio`) cuts cost linearly; keep 100% where volume is low.
- Tail sampling saves storage but costs Collector compute and engineering time (OpenTelemetry names this
  trade-off); adding backend capacity can be cheaper.
- Managed pricing: Grafana Cloud Pro $0.05 processing + $0.40 write + $0.10 retention per GB; Honeycomb Pro
  from $150/month for 750M events; Datadog APM per host. Object storage makes self-run Tempo cheap per GB
  but not free in people's time.

## Sources
- [Sampling](https://opentelemetry.io/docs/concepts/sampling/) · OpenTelemetry · head vs tail, when to sample (~1,000 traces/s) and when not (read 2026-12-04)
- [Zero-code instrumentation](https://opentelemetry.io/docs/concepts/instrumentation/zero-code/) · OpenTelemetry · what auto-instrumentation covers, languages (read 2026-12-04)
- [Collector](https://opentelemetry.io/docs/collector/) · OpenTelemetry · when to use one, direct export for small setups (read 2026-12-04)
- [SDK environment variables](https://opentelemetry.io/docs/specs/otel/configuration/sdk-environment-variables/) · OpenTelemetry · `OTEL_TRACES_SAMPLER` values and default (read 2026-12-04)
- [Deployment environment](https://opentelemetry.io/docs/specs/semconv/resource/deployment-environment/) · OpenTelemetry · `deployment.environment.name`, stable (read 2026-12-04)
- [Status](https://opentelemetry.io/status/) · OpenTelemetry · traces and metrics stable in Java, JS, Python, Go, .NET; logs still in development for JS and Python (read 2026-12-04)
- [Trace Context](https://www.w3.org/TR/trace-context/) · W3C Recommendation · `traceparent` format (read 2026-12-04)
- [Tempo architecture](https://grafana.com/docs/tempo/latest/introduction/architecture/) · Grafana Labs · object storage, OTLP, Kafka only in microservices mode (read 2026-12-04)
- [Jaeger documentation](https://www.jaegertracing.io/docs/latest/) · Jaeger · v2 built on the OTel Collector, storage backends (read 2026-12-04)
- [Grafana Cloud pricing](https://grafana.com/pricing/) · Grafana Labs · traces free tier and per-GB prices (read 2026-12-04)
- [Honeycomb pricing](https://www.honeycomb.io/pricing) · Honeycomb · free 20M events, Pro from $150 (read 2026-12-04)
- [Datadog pricing](https://www.datadoghq.com/pricing/) · Datadog · APM per host (read 2026-12-04)
