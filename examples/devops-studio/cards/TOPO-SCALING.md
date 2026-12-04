# TOPO-SCALING · How much capacity do we need, and how do we grow it?

- **Area**: topology
- **Owner**: testing
- **Related checks**: DOP32, DOP33, DOP38, DOP30
- **Last checked**: 2026-12-04

## Short answer
Measure before you scale: a breakpoint load test tells you how many requests one instance serves before
latency or errors cross your threshold, and which part breaks first (often the database, not the app).
For most small teams the answer is a bigger machine (vertical) and fixing the slow queries; it costs a
restart, not an architecture. Go horizontal when you already need two instances for availability
([TOPO-SERVERS](TOPO-SERVERS.md) step 3) or one machine size no longer fits. Turn on autoscaling only for traffic that varies
a lot within a day and on a stateless tier with bounds, never as a substitute for knowing capacity. Put a
queue in front of work that does not need an answer within the request (email, exports, webhooks).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · measured single instance | Know the capacity of one instance from a load test; vertical resize when headroom falls under ~50%. Tools: k6, oha, hey, vegeta | `load` tiny or small; tier 0-1 | the VM; load tests run from a laptop or CI | one developer | 1-2 days |
| 2 · background work in a queue | Slow or bursty work leaves the request path: a job queue (BullMQ, Sidekiq, Celery, a Postgres-backed queue, SQS, Cloud Tasks, Azure Queue Storage) with its own workers | emails, file processing, webhooks, imports, third-party calls | 0-50 extra | same | days |
| 3 · fixed horizontal pool | N stateless instances behind a load balancer, N chosen from the load test plus one spare (N+1); manual or scheduled resize | `99.9%`, `load` small to medium, predictable traffic | N x instance + load balancer | for `99.9%` around the clock: self-healing redundancy (health-checked load balancer, managed HA) plus a business-hours promise, or a staffed rotation ([PROC-TEAM](PROC-TEAM.md)); never one part-time person | 1-2 weeks after the app is stateless |
| 4 · bounded autoscaling | Autoscaler with min, max and a demand metric: EC2 Auto Scaling, GCE managed instance groups, Azure VM scale sets, Kubernetes HPA, Cloud Run / Amazon ECS Express Mode / Container Apps instance limits | traffic varies more than ~3x within a day or week (illustrative), or spikes from campaigns | pay per use, plus the min floor | IaC, metrics, someone who reads scaling events | 2-4 weeks |
| 5 · capacity planning as a practice | Forecast from growth, quarterly load tests at projected peak, per-tenant quotas, load shedding, SLO-driven headroom | `load` large, tier 3, multi-tenant | team time | SRE or platform team | ongoing |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | none, or 1 with a smoke test | No traffic to plan for; note the instance size and move on |
| Tier 1 · first customers | 1, plus 2 for any slow work | One measured instance and a queue cover most startups; vertical resize is a restart |
| Tier 2 · growth | 3, plus 2 | Two or more instances exist for availability anyway; size them from a test |
| Tier 3 · enterprise or `99.95%+` | 3 or 4 with static headroom, plus 5 | Failover capacity must exist before a failure ([TOPO-SERVERS](TOPO-SERVERS.md) step 4); autoscaling only on top |
| Spiky traffic (launches, ticket sales, TV) | 2 + 4, with a pre-scaled floor before known events | Scale-up takes minutes; a queue and a raised minimum absorb the first wave |
| Serverless or scale-to-zero PaaS | 4 by construction | Set a max to cap cost and protect the database; set a min of 1 if cold starts break the latency SLO |
| No ops people | 1 or a PaaS with instance limits | An autoscaler nobody watches can scale a bug into a bill |

## Move up when
- **Headroom below ~50% at peak** (CPU, memory, connection pool, or p95 latency within 2x of the SLO) on the
  last load test or in production metrics → resize up (step 1) or add an instance (step 3). Thresholds are
  illustrative; the SRE workbook advice is to keep services "far from key system bottlenecks".
- **Requests wait on slow work** (p95 dominated by a third-party call, an email, a PDF) → step 2.
- **The largest sensible machine is within 2x of peak**, or a restart for resize is not acceptable → step 3.
- **Daily peak / trough ratio above ~3x and the floor costs real money**, or scaling by hand happens more
  than once a month → step 4.
- **Queue age grows during peaks and takes longer than the peak to drain** → more consumers, backpressure,
  or priority queues (AWS Builders' Library).
- **Several tenants share capacity and one can starve the others** → per-tenant quotas and limits (step 5).

## Do not adopt when
- **Autoscaling a tier whose bottleneck is downstream**: more app instances send more load to the same
  database and make the outage worse (SRE workbook). Scale or protect the database first: connection
  pooling (PgBouncer, RDS Proxy), read replicas, query fixes.
- **Autoscaling as failover**: launching capacity during a zone failure depends on the control plane when
  it is least reliable (AWS REL11-BP05). Pre-provision failover capacity.
- **Autoscaling without a max**: a CPU-burning bug or an attack scales into the quota and the invoice. Set
  min and max and check the quota covers the max.
- **Stateful instances**: sessions pinned to a busy node do not move when instances are added.
- **Queues for work the user waits on**: a queue trades latency for durability; if the user needs the
  answer now, a queue only hides the overload. Shed load (429/503) instead.
- **Load testing production without a plan**: a game day needs low traffic, people present and a stop
  button (AWS REL07-BP04).

## Minimum good setup
**Load test that states capacity (DOP32)**: run it against staging that matches production in size and
config; start with a smoke test, then increase until it breaks (breakpoint), then hold average load for
hours (soak) to find leaks.

```javascript
// loadtest/capacity.js: run with `k6 run loadtest/capacity.js`; k6 exits non-zero when a threshold fails
import http from 'k6/http';
export const options = {
  scenarios: {
    breakpoint: { executor: 'ramping-arrival-rate', startRate: 5, timeUnit: '1s',
      preAllocatedVUs: 50, maxVUs: 500,
      stages: [{ target: 200, duration: '10m' }] },   // illustrative: raise until it breaks
  },
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: true }],
    http_req_duration: [{ threshold: 'p(95)<500', abortOnFail: true, delayAbortEval: '30s' }],
  },
};
export default function () { http.get(`${__ENV.BASE_URL}/api/items`); }
```

Record in the repo (README or `docs/capacity.md`): requests/s per instance at the threshold, the first
component to fail, the metric that warned first, the date and the commit.

**Capacity sizing**
- Instances needed = peak rate / tested rate per instance, rounded up, plus one spare (N+1) or plus a zone
  (static stability). Measure capacity in resources (CPU, connections), not only requests/s: requests
  differ in cost (SRE book, Handling Overload).
- Re-test when traffic doubles, after a big release, and quarterly at tier 3.

**Overload protection (with DOP33)**
- Bound queues and in-flight requests; return 429/503 fast instead of queueing (SRE: queues of about half
  the thread pool or less).
- Timeouts and deadlines on every outbound call; retries with jittered exponential backoff, at one layer
  only, with a budget (SRE: at most 3 attempts, retries under ~10% of requests).
- Graceful shutdown that drains within the supervisor's or load balancer's timeout (DOP38).

**Autoscaling (step 4)**
- Kubernetes HPA needs resource requests set, or CPU utilization is undefined and it does nothing. Defaults:
  15 s sync, 10% tolerance, scale-down stabilization 300 s, scale-up immediate (up to 100% or 4 pods per
  15 s).
- Scale on a metric that tracks demand in both directions (requests per target, queue depth or age), not
  only CPU; scale up fast, down slowly; give new instances a warm-up period; keep a documented switch to
  turn autoscaling off.
- Scheduled scaling for known events (campaigns, business hours).

**Queues (step 2)**
- Alarm on the age of the oldest message, not only on depth; a dead-letter queue with an alarm; idempotent
  consumers (a message can arrive twice); visibility timeout longer than the slowest job.

**Scheduled jobs** (once there are two instances, cron on each runs every job twice)
- One scheduler, not cron on every instance: the platform's cron (Render cron jobs, Cloud Scheduler, a
  Fly.io scheduled machine, all to verify per platform), a Kubernetes `CronJob` with
  `concurrencyPolicy: Forbid`, or a systemd timer on one designated VM; or a queue's repeatable jobs.
- Jobs are idempotent: Kubernetes itself warns that a CronJob may create two Jobs or none for one schedule.
  Take a lock (Postgres advisory lock) when a duplicate run would do harm.
- Each job pings a heartbeat (dead man's switch) on success, so a job that stops running alerts
  ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)).

## Automate
- Step 1: a load-test workflow run on demand or nightly against staging (k6 in CI, thresholds as the gate).
- Step 2: consumer restarts and DLQ alarms.
- Step 3-4: instance count in IaC; the autoscaler owns the count, the pipeline does not edit it (AWS
  REL07-BP01 warns the two undo each other).
- Leave manual: raising the max, pre-scaling before a known event, and the kill switch that disables
  autoscaling.

## Where to look
- **In the repo**: `**/*.k6.js`, `loadtest/`, `k6/`, `*.jmx` (JMeter), `locustfile.py`, `artillery*.yml`,
  `gatling/`; queue libraries (`bullmq`, `bull`, `sidekiq`, `celery`, `rq`, `pg-boss`, `@aws-sdk/client-sqs`);
  `HorizontalPodAutoscaler`, `KEDA ScaledObject`, `aws_autoscaling_group`, `aws_appautoscaling_policy`,
  `google_compute_autoscaler`, `azurerm_monitor_autoscale_setting`; `fly.toml` (`auto_stop_machines`,
  `min_machines_running`); Cloud Run `minScale`/`maxScale` annotations; resource `requests`/`limits`;
  pool sizes (`max_connections`, `pool.max`).
- **Outside the repo** (read-only): `kubectl get hpa`, `kubectl top pods`, `kubectl describe hpa <name>`
  (events); `aws autoscaling describe-auto-scaling-groups`, `aws autoscaling describe-scaling-activities`;
  `gcloud compute instance-groups managed describe`; `gcloud run services describe`; CloudWatch, Cloud
  Monitoring or Prometheus graphs of CPU, p95 latency, pool usage and queue age at last month's peak.

## Operate it
- **Saturation (latency rises, then errors)**: find the first saturated resource (CPU, DB connections,
  memory); shed or rate-limit, then add capacity; check retries are not multiplying the load.
- **Autoscaler flapping or stuck**: look at scaling events; unhealthy instances can hold the average down
  and stall scale-up; fix the health check or use a load-balancer metric.
- **Scale-out hurts the database**: connection count jumps with instances; cap pools per instance, add a
  pooler.
- **Queue backlog**: recovery can take as long as the outage again; add consumers temporarily, prioritise
  fresh work, sideline stale messages.
- **Cold starts on scale-to-zero**: raise the min to 1 for latency-sensitive routes.
- **Bill spike**: a max reached by a bug or bot traffic; check the edge rate limits ([TOPO-EDGE](TOPO-EDGE.md)).

## Cost levers
- Fix the expensive queries before buying machines; the cheapest capacity is less work per request.
- Vertical first while the machine is small; horizontal pays when you need two instances anyway.
- Autoscaling cuts the off-peak bill only when the floor is low; static headroom for failover is a
  deliberate cost ([TOPO-SERVERS](TOPO-SERVERS.md)).
- Spot or preemptible instances for queue workers and batch, never for the only instance.
- Scale-to-zero platforms: idle minimum instances are billed (Cloud Run bills idle min instances at a lower
  rate with request-based billing, full rate with instance-based billing).

## Sources
- [Handling Overload](https://sre.google/sre-book/handling-overload/) · Google SRE book · capacity in resources not QPS, per-customer limits, retry budgets (read 2026-12-04)
- [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) · Google SRE book · queue sizing, load shedding, retries, load testing to the breaking point, N+2 example (read 2026-12-04)
- [Managing Load](https://sre.google/workbook/managing-load/) · Google SRE workbook · autoscaling pitfalls: downstream capacity, min/max bounds, kill switch (read 2026-12-04)
- [REL07-BP04 Load test your workload](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07-bp04.html) · AWS Well-Architected · production-like environment, find the breaking point, re-test as demand grows (read 2026-12-04)
- [REL07-BP01 Use automation when obtaining or scaling resources](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07-bp01.html) · AWS Well-Architected · scaling within limits, pipeline vs scaler conflicts (read 2026-12-04)
- [REL11-BP05 Use static stability](https://docs.aws.amazon.com/wellarchitected/latest/framework/rel11-bp05.html) · AWS Well-Architected · do not acquire capacity during failure (read 2026-12-04)
- [Avoiding insurmountable queue backlogs](https://builder.aws.com/content/3EuRcgkTP1MI0c7zM8W6HL3WIqA/avoiding-insurmountable-queue-backlogs) · Amazon Builders' Library · queue age metrics, DLQs, backlog recovery (read 2026-12-04)
- [Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/) · Kubernetes · algorithm, 15 s sync, 10% tolerance, 300 s scale-down window, resource requests needed (read 2026-12-04)
- [Load test types](https://grafana.com/docs/k6/latest/testing-guides/test-types/) · Grafana k6 · smoke, average, stress, soak, spike, breakpoint (read 2026-12-04)
- [Thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/) · Grafana k6 · threshold syntax, abortOnFail, non-zero exit on failure (read 2026-12-04)
- [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/) · Kubernetes · concurrencyPolicy Forbid, two Jobs or none per schedule, idempotent jobs (read 2026-12-04)
- [App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) · AWS · closed to new customers, ECS Express Mode recommended with auto scaling (read 2026-12-04)
- [Minimum instances (Cloud Run)](https://docs.cloud.google.com/run/docs/configuring/min-instances) · Google Cloud · cold starts and billing of idle minimum instances (read 2026-12-04)
- [API4:2023 Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption) · OWASP · resource limits, rate limits, spending limits (read 2026-12-04)
