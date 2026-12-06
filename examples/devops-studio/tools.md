# DevOps tools: the catalogue a report answers

Teams ask by name: "do we need Docker? Kubernetes? Kafka? Grafana? Terraform?". The report answers every row of
this catalogue for the reviewed service, in the section "Tools: needed or not" of
[report-template.md](report-template.md), with one verdict per row:

- **now**: a launch-plan row puts it in place (the row number);
- **later**: the signal that makes it worth it (and the "Not now" row, when there is one);
- **not for this service**: why, from the facts (services, load, team size, tier);
- **already in place**: what the team runs today, with the evidence.

A row is a category, not a product: the verdict names the tool that fits, or none. The card in the last column
decides; a row with no card is decided from the facts and marked "engineering judgement". The tool names are
examples, not a ranking or an endorsement: prices, editions and licences come from the card's sources.

## Code and build

| Category | Common tools | Card |
|---|---|---|
| Source hosting and review rules | GitHub, GitLab, Forgejo; rulesets, CODEOWNERS | [CD-PIPELINE](cards/CD-PIPELINE.md) |
| CI | GitHub Actions, GitLab CI, Woodpecker, Buildkite | [CD-PIPELINE](cards/CD-PIPELINE.md) |
| Dependency updates | Dependabot, Renovate | [SEC-PATCHING](cards/SEC-PATCHING.md) |
| Code and secret scanning | Semgrep, CodeQL, gitleaks, TruffleHog | [CD-PIPELINE](cards/CD-PIPELINE.md), [SEC-SECRETS](cards/SEC-SECRETS.md) |
| Vulnerability scanning of images and dependencies | Trivy, Grype, npm audit, OSV-Scanner | [SEC-PATCHING](cards/SEC-PATCHING.md) |
| Build artifact and package registry | GitHub Releases, GHCR, Harbor, an npm or PyPI registry | [CD-ARTIFACT](cards/CD-ARTIFACT.md) |
| SBOM, provenance and signing | Syft, cosign, SLSA build provenance | [CD-ARTIFACT](cards/CD-ARTIFACT.md) |
| End-to-end and API tests | Playwright, Cypress, Hurl, Postman with Newman | none yet: engineering judgement |
| Security tests of the running app | OWASP ZAP, Nuclei | [SEC-API](cards/SEC-API.md) |

## Deploy and release

| Category | Common tools | Card |
|---|---|---|
| Deploy and rollback | a deploy script, Kamal, Capistrano, the platform's deploy | [CD-RELEASE](cards/CD-RELEASE.md) |
| GitOps agent | Argo CD, Flux | [IAC-GITOPS](cards/IAC-GITOPS.md) |
| Database schema migrations | the framework's migrations, Prisma Migrate, Flyway, Liquibase, Atlas | [CD-DBMIGRATIONS](cards/CD-DBMIGRATIONS.md) |
| Feature flags | Unleash, Flagsmith, GrowthBook, a config switch | [CD-RELEASE](cards/CD-RELEASE.md) |
| Environments (staging, previews) | a second host, preview deploys, ephemeral environments | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md) |
| Test data: masking and synthetic data | seed scripts, Faker, masked copies of production | [TOPO-ENVIRONMENTS](cards/TOPO-ENVIRONMENTS.md), [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) |

## Run

| Category | Common tools | Card |
|---|---|---|
| Where it runs | a VM, a PaaS (Render, Fly.io), serverless, a managed container service | [RUN-WHERE](cards/RUN-WHERE.md) |
| Process manager on a VM | systemd, PM2, supervisord | [RUN-PROCESS](cards/RUN-PROCESS.md) |
| Containers | Docker, Podman, Docker Compose | [RUN-CONTAINERS](cards/RUN-CONTAINERS.md) |
| Orchestrator | Kubernetes (managed: EKS, GKE, AKS; light: k3s), Nomad | [RUN-K8S](cards/RUN-K8S.md) |
| Service mesh | Istio, Linkerd, Cilium | [SEC-NETWORK](cards/SEC-NETWORK.md) |
| Server count and placement | one host, two hosts, more regions | [TOPO-SERVERS](cards/TOPO-SERVERS.md) |
| Capacity and autoscaling | vertical sizing, autoscaling groups, the Horizontal Pod Autoscaler | [TOPO-SCALING](cards/TOPO-SCALING.md) |
| Load testing | k6, Locust, Gatling | [TOPO-SCALING](cards/TOPO-SCALING.md) |

## Edge and network

| Category | Common tools | Card |
|---|---|---|
| Reverse proxy, TLS and load balancer | Caddy, nginx, Traefik, HAProxy, a cloud load balancer | [TOPO-EDGE](cards/TOPO-EDGE.md) |
| CDN, WAF and DDoS protection | Cloudflare, Fastly, Bunny, the cloud's WAF | [TOPO-EDGE](cards/TOPO-EDGE.md) |
| API gateway and rate limiting | the proxy's limits, Kong, a cloud API gateway | [SEC-API](cards/SEC-API.md) |
| DNS and certificates | the registrar's or the cloud's DNS, ACME (Let's Encrypt), cert-manager | [TOPO-EDGE](cards/TOPO-EDGE.md) |
| Private access to servers | WireGuard, Tailscale, a bastion, SSH certificates | [SEC-NETWORK](cards/SEC-NETWORK.md) |
| Outbound email | Postmark, Amazon SES, Resend, a relay | [TOPO-EMAIL](cards/TOPO-EMAIL.md) |

## Data

| Category | Common tools | Card |
|---|---|---|
| Database hosting | a managed database (Atlas, RDS, Cloud SQL, Neon) or self-run | [DATA-HOSTING](cards/DATA-HOSTING.md) |
| Backups and restore | the provider's snapshots and PITR, pgBackRest, mongodump, restic, Object Lock buckets, a mirror of the Git host | [DATA-BACKUPS](cards/DATA-BACKUPS.md) |
| Cache | Redis, Valkey, an in-process cache | [DATA-SCALING](cards/DATA-SCALING.md) |
| Search engine | the database's own search, OpenSearch, Meilisearch, Typesense | none yet: engineering judgement |
| User files and object storage | S3-compatible storage (S3, R2, OVH, MinIO) | [DATA-FILES](cards/DATA-FILES.md) |
| Retention and deletion | TTL indexes, lifecycle rules, deletion jobs | [DATA-LIFECYCLE](cards/DATA-LIFECYCLE.md) |
| Message broker and streaming | Kafka, Redpanda, RabbitMQ, NATS, a managed queue (SQS, Pub/Sub) | none yet: engineering judgement |
| Background jobs, schedulers and workflow engines | cron, systemd timers, a job queue on the database or Redis (BullMQ, Sidekiq), Temporal | none yet: engineering judgement |
| Data imports and pipelines | scheduled scripts, Airbyte, dbt, Dagster | none yet: engineering judgement |

## Infrastructure and configuration

| Category | Common tools | Card |
|---|---|---|
| Infrastructure as code | OpenTofu, Terraform, Pulumi, the cloud's own (CloudFormation, Bicep) | [IAC-TOOLS](cards/IAC-TOOLS.md) |
| IaC state and safe changes | a remote state backend with locking, plan in CI | [IAC-STATE](cards/IAC-STATE.md) |
| Host configuration and images | cloud-init, Ansible, Packer, NixOS | [IAC-HOSTS](cards/IAC-HOSTS.md) |
| OS and runtime patching | unattended-upgrades, Livepatch, image rebuilds | [SEC-PATCHING](cards/SEC-PATCHING.md) |

## Security and access

| Category | Common tools | Card |
|---|---|---|
| Secrets manager | SOPS, Vault or OpenBao, the cloud's secrets manager, systemd credentials, 1Password; OIDC federation so CI holds no cloud keys | [SEC-SECRETS](cards/SEC-SECRETS.md) |
| Identity, MFA and access to production | the provider's SSO, hardware keys, Teleport, break-glass accounts | [SEC-ACCESS](cards/SEC-ACCESS.md) |
| Security baseline and hardening | CIS benchmarks, Lynis, systemd sandboxing | [SEC-BASELINES](cards/SEC-BASELINES.md) |
| Policy as code | OPA, Conftest, Checkov, tflint | [IAC-TOOLS](cards/IAC-TOOLS.md) |
| Audit logs (who did what) | an append-only table, the providers' audit logs, the Git host's audit log | [SEC-ACCESS](cards/SEC-ACCESS.md) |
| Developer and operator devices | disk encryption, screen lock, hardware keys, device management (MDM) | [SEC-BASELINES](cards/SEC-BASELINES.md) |

## Observe and respond

| Category | Common tools | Card |
|---|---|---|
| Metrics and dashboards | Prometheus, Grafana, VictoriaMetrics, a hosted one (Grafana Cloud, Datadog) | [OBS-METRICS](cards/OBS-METRICS.md) |
| Logs | journald, Loki, Vector, a hosted one (Better Stack, Axiom) | [OBS-LOGS](cards/OBS-LOGS.md) |
| Tracing | OpenTelemetry, Tempo, Jaeger | [OBS-TRACING](cards/OBS-TRACING.md) |
| Error tracking | Sentry, GlitchTip | [OBS-LOGS](cards/OBS-LOGS.md) |
| Uptime checks and heartbeats | UptimeRobot, Better Stack, Healthchecks.io, Uptime Kuma | [OBS-ALERTS-SLO](cards/OBS-ALERTS-SLO.md) |
| Alerting, paging and on-call | the monitor's alerts, PagerDuty, Opsgenie, Grafana OnCall | [INC-RESPONSE](cards/INC-RESPONSE.md) |
| Status page and incident communication | a hosted status page, an email list | [INC-RESPONSE](cards/INC-RESPONSE.md) |
| Runbooks and postmortems | Markdown in the repo, a postmortem template | [INC-RUNBOOKS](cards/INC-RUNBOOKS.md), [INC-POSTMORTEM](cards/INC-POSTMORTEM.md) |
| Disaster recovery | restore drills, a second region, cross-account copies | [INC-DR](cards/INC-DR.md) |

## AI and model operations

For services that call language models or run agents.

| Category | Common tools | Card |
|---|---|---|
| Model gateway, routing and spend caps | OpenRouter, LiteLLM, Portkey, the provider's spend limits and per-key caps | none yet: engineering judgement |
| LLM tracing and cost per run | Langfuse, Helicone, OpenTelemetry GenAI conventions | none yet: engineering judgement |
| Evals and quality gates for agents | promptfoo, an eval set run in CI, human review of samples | none yet: engineering judgement |
| Agent guardrails: prompt injection and tool permissions | sandboxing (Landlock, containers), allow-listed tools, read-only credentials, human approval | none yet: engineering judgement |

## Cost

| Category | Common tools | Card |
|---|---|---|
| Budgets and cost alerts | the provider's budgets, Infracost, OpenCost | [COST-FINOPS](cards/COST-FINOPS.md) |
| Managed or self-run | a TCO comparison per component | [COST-TCO](cards/COST-TCO.md) |

## Adding a row

A category goes here when a team asks about it and no row answers. Write the row with the card that decides
it, or "none yet" and open an issue for the card: a row decided by judgement twice in a row is a card to write.
