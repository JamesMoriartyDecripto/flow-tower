# 480-04: the inventory says which step of each card a repo is on

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines (split the signal table into two files if needed); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md and cards/README.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/cards/README.md (the Index: card ids), examples/devops-studio/scripts/inventory.mjs (how files are listed and read, symlinks skipped, size limits), detect-runtime.mjs (deployFiles, for style), facts.d.mts, and tests/devops-studio-inventory.test.ts.

The experts answer from decision cards, each a ladder of steps. They need to know which step a repo is on before they read it. Add a table-driven detector.
1. New examples/devops-studio/scripts/platform-signals.mjs exporting `PLATFORM_SIGNALS`: an array of `{ card, step, path?: RegExp, text?: RegExp, inPath?: RegExp }`. `path` matches the repo-relative path (forward slashes); `text` matches file content, tested only on files whose path matches `inPath` (or `path` when given). A signal matches a file when every given condition matches. Transcribe exactly this table (card · step · conditions):
   - RUN-WHERE · paas · path `(^|/)(fly\.toml|render\.yaml|railway\.(json|toml)|Procfile|app\.json|apprunner\.yaml|vercel\.json|netlify\.toml|wrangler\.toml)$` or `(^|/)\.do/app\.yaml$`
   - RUN-WHERE · functions · path `(^|/)(serverless\.ya?ml|host\.json)$`; and text `AWS::Serverless` in `(^|/)template\.ya?ml$`; and text `resource "aws_lambda_function"` in `\.tf$`
   - RUN-WHERE · vm · text `resource "(aws_instance|hcloud_server|digitalocean_droplet|google_compute_instance|azurerm_linux_virtual_machine)"` in `\.tf$`
   - RUN-WHERE · container-service · text `resource "(aws_ecs_service|google_cloud_run_v2_service|azurerm_container_app)"` in `\.tf$`
   - RUN-WHERE · managed-kubernetes · text `resource "(aws_eks_cluster|google_container_cluster|azurerm_kubernetes_cluster)"` in `\.tf$`
   - RUN-PROCESS · systemd · path `\.(service|timer|socket)$`
   - RUN-PROCESS · pm2 · path `(^|/)(ecosystem\.config\.(c?js|json)|pm2\.json)$`
   - RUN-PROCESS · kamal · text `^servers:` in `(^|/)config/deploy\.ya?ml$`
   - RUN-CONTAINERS · image · path `(^|/)(Dockerfile[^/]*|[^/]+\.Dockerfile|Containerfile)$`
   - RUN-CONTAINERS · compose · path `(^|/)(docker-)?compose[^/]*\.ya?ml$`
   - RUN-K8S · manifests · text `^kind:\s*(Deployment|StatefulSet|DaemonSet|CronJob)\s*$` in `\.ya?ml$`
   - RUN-K8S · helm · path `(^|/)(Chart\.yaml|helmfile\.ya?ml)$`
   - RUN-K8S · kustomize · path `(^|/)kustomization\.ya?ml$`
   - RUN-K8S · nomad · path `\.nomad(\.hcl)?$`
   - RUN-K8S · ingress-nginx-retired · text `ingressClassName:\s*["']?nginx` in `\.ya?ml$`
   - TOPO-EDGE · proxy · path `(^|/)(Caddyfile|haproxy\.cfg|traefik\.(ya?ml|toml)|nginx[^/]*\.conf)$` or `(^|/)conf\.d/[^/]+\.conf$`
   - TOPO-EDGE · certificates · text `^kind:\s*(Certificate|ClusterIssuer|Issuer)\s*$` in `\.ya?ml$`
   - TOPO-EDGE · cloud-edge · text `resource "(aws_lb|aws_alb|aws_wafv2_web_acl|aws_cloudfront_distribution|cloudflare_record|cloudflare_dns_record|cloudflare_ruleset|google_compute_security_policy)"` in `\.tf$`
   - TOPO-SERVERS · spread · text `(PodDisruptionBudget|topologySpreadConstraints)` in `\.ya?ml$`; and text `multi_az\s*=\s*true` in `\.tf$`
   - TOPO-SCALING · autoscaling · text `^kind:\s*(HorizontalPodAutoscaler|ScaledObject)\s*$` in `\.ya?ml$`; and text `resource "(aws_autoscaling_group|aws_appautoscaling_policy|google_compute_autoscaler)"` in `\.tf$`
   - TOPO-SCALING · load-test · path `(\.k6\.(js|ts)|(^|/)locustfile\.py|(^|/)artillery[^/]*\.ya?ml|\.jmx)$` or `(^|/)(k6|loadtest|load-tests?)/[^/]+\.(js|ts)$`
   - TOPO-SCALING · queue · text `"(bullmq|bull|pg-boss|bee-queue|@aws-sdk/client-sqs)"\s*:` in `(^|/)package\.json$`; and text `^(celery|rq|dramatiq)\b` in `(^|/)requirements[^/]*\.txt$`
   - TOPO-ENVIRONMENTS · per-env-config · path `(^|/)(\.env\.(staging|production|prod)[^/]*|values-[^/]+\.ya?ml)$` or `(^|/)(envs|environments|overlays)/(dev|staging|stage|prod|production)/`
   - TOPO-ENVIRONMENTS · previews · text `(previews:|auto_stop_in:|deploy-preview)` in `(^|/)(render\.yaml|\.gitlab-ci\.yml|netlify\.toml)$`
   - IAC-TOOLS · terraform · path `\.(tf|tofu)$`
   - IAC-TOOLS · pulumi · path `(^|/)Pulumi(\.[^/]+)?\.ya?ml$`
   - IAC-TOOLS · cdk-bicep-cfn · path `(^|/)cdk\.json$|\.bicep$`; and text `AWSTemplateFormatVersion` in `\.(ya?ml|json)$`
   - IAC-TOOLS · ansible · path `(^|/)(ansible\.cfg|playbook[^/]*\.ya?ml|site\.ya?ml)$` or `(^|/)roles/[^/]+/tasks/[^/]+\.ya?ml$`
   - IAC-HOSTS · cloud-init · text `^#cloud-config` in `\.(ya?ml|cfg|txt|sh|tpl)$|(^|/)user-data[^/]*$`
   - IAC-HOSTS · packer · path `\.pkr\.(hcl|json)$`
   - IAC-HOSTS · auto-patching · text `unattended-upgrades` in `\.(ya?ml|sh|cfg|tpl)$`
   - IAC-STATE · remote-state · text `backend\s+"(s3|gcs|azurerm|remote|http|pg|consul)"` in `\.(tf|tofu)$`
   - IAC-STATE · state-committed · path `\.tfstate(\.backup)?$`
   - IAC-STATE · policy-lint · path `(^|/)(\.tflint\.hcl|atlantis\.ya?ml|\.checkov\.ya?ml)$|\.rego$`
   - IAC-GITOPS · argo-cd · text `^kind:\s*(Application|ApplicationSet|AppProject)\s*$` in `\.ya?ml$`
   - IAC-GITOPS · flux · path `(^|/)gotk-(components|sync)\.yaml$`; and text `^kind:\s*HelmRelease\s*$` in `\.ya?ml$`
   - CD-PIPELINE · actions-lockfile · path `(^|/)\.github/workflows/actions\.lock$`
   - CD-PIPELINE · monorepo · path `(^|/)(nx\.json|turbo\.json|pnpm-workspace\.yaml|lerna\.json|MODULE\.bazel)$`
   - CD-PIPELINE · pre-commit · path `(^|/)\.pre-commit-config\.ya?ml$`
   - CD-RELEASE · deploy-script · path `(^|/)(scripts/)?deploy[^/]*\.sh$`
   - CD-RELEASE · feature-flags · path `(^|/)flagd\.json$`; and text `@openfeature/` in `(^|/)package\.json$`
   - CD-RELEASE · progressive · text `^kind:\s*Rollout\s*$` in `\.ya?ml$`
   - CD-RELEASE · release-tooling · path `(^|/)(release-please-config\.json|\.goreleaser\.ya?ml|\.releaserc[^/]*)$`
   - CD-ARTIFACT · provenance · text `(actions/attest|anchore/sbom-action|syft |cosign |slsa-github-generator)` in `(^|/)\.github/workflows/[^/]+\.ya?ml$`
   - CD-DBMIGRATIONS · migrations · path `(^|/)(prisma/migrations|db/migrate|alembic/versions|migrations)/[^/]+$` or `(^|/)(flyway\.(conf|toml)|atlas\.hcl|sqitch\.plan|knexfile\.[cm]?[jt]s|drizzle\.config\.[cm]?[jt]s|migrate-mongo-config\.[cm]?js)$`
   - CD-DBMIGRATIONS · schema-sync-in-prod · text `synchronize:\s*true` in `(^|/)(ormconfig|data-source)[^/]*\.([cm]?[jt]s|json)$`; and text `prisma db push` in `(\.sh|(^|/)package\.json|\.ya?ml)$`
   - OBS-LOGS · structured-logger · text `"(pino|winston|bunyan)"\s*:` in `(^|/)package\.json$`; and text `^(structlog|loguru)\b` in `(^|/)requirements[^/]*\.txt$`
   - OBS-LOGS · shipper · path `(^|/)(fluent-bit\.(conf|ya?ml)|vector\.(ya?ml|toml)|filebeat\.ya?ml|config\.alloy|[^/]+\.alloy)$`
   - OBS-LOGS · promtail-eol · path `(^|/)promtail[^/]*\.ya?ml$`
   - OBS-METRICS · app-metrics · text `"(prom-client|@opentelemetry/sdk-metrics)"\s*:` in `(^|/)package\.json$`; and text `^prometheus[_-]client\b` in `(^|/)requirements[^/]*\.txt$`
   - OBS-METRICS · prometheus · path `(^|/)prometheus\.ya?ml$`; and text `^kind:\s*(ServiceMonitor|PodMonitor)\s*$` in `\.ya?ml$`
   - OBS-TRACING · opentelemetry · text `"@opentelemetry/` in `(^|/)package\.json$`; and path `(^|/)otel(col|-collector)[^/]*\.ya?ml$`
   - OBS-TRACING · vendor-apm · text `"(dd-trace|newrelic|@sentry/[a-z-]+|elastic-apm-node)"\s*:` in `(^|/)package\.json$`
   - OBS-ALERTS-SLO · alert-rules · path `(^|/)alertmanager\.ya?ml$|\.rules\.ya?ml$`; and text `^kind:\s*PrometheusRule\s*$` in `\.ya?ml$`
   - OBS-ALERTS-SLO · uptime-heartbeat · path `(^|/)\.upptimerc\.ya?ml$`; and text `hc-ping\.com` in `\.(sh|ya?ml|service|timer|cron|[cm]?[jt]s|py)$`
   - INC-RUNBOOKS · runbooks · path `(^|/)(runbooks?/[^/]+\.md|RUNBOOK[^/]*\.md|OPERATIONS\.md|ON_?CALL\.md)$`
   - INC-POSTMORTEM · postmortems · path `(^|/)(postmortems?|incidents)/[^/]+\.md$`
   - INC-RESPONSE · paging · text `resource "(pagerduty_[a-z_]+|opsgenie_[a-z_]+|grafana_oncall_[a-z_]+)"` in `\.tf$`; and text `(pagerduty_configs|opsgenie_configs)` in `(^|/)alertmanager\.ya?ml$`
   - INC-DR · dr-plan · path `(^|/)docs/(dr|disaster-recovery|bcp)[^/]*\.md$`; and text `^kind:\s*(Schedule|Backup)\s*$` in `\.ya?ml$`
   - DATA-HOSTING · managed-db · text `resource "(aws_db_instance|aws_rds_cluster|google_sql_database_instance|mongodbatlas_[a-z_]*cluster|azurerm_[a-z]+_flexible_server|digitalocean_database_cluster|aws_elasticache_[a-z_]+)"` in `\.tf$`
   - DATA-HOSTING · self-run-db · text `image:\s*["']?(docker\.io/)?(library/)?(postgres|mysql|mariadb|mongo|redis|valkey)(:|["']?\s*$)` in `\.ya?ml$`
   - DATA-HOSTING · k8s-operator · text `apiVersion:\s*postgresql\.cnpg\.io/` in `\.ya?ml$`
   - DATA-BACKUPS · backup-job · text `\b(pg_dump|pg_basebackup|mysqldump|mongodump|restic|borg|wal-g|pgbackrest)\b` in `\.(sh|ya?ml|service|timer|cron|py|[cm]?js)$`
   - DATA-BACKUPS · cloud-backup · text `resource "(aws_backup_plan|mongodbatlas_cloud_backup_schedule)"` in `\.tf$`
   - DATA-SCALING · pooler · path `(^|/)pgbouncer\.ini$`
   - DATA-LIFECYCLE · ttl · text `expireAfterSeconds` in `\.([cm]?[jt]s|py|go|java|rb)$`
   - DATA-LIFECYCLE · dump-committed · path `\.(dump|sql\.gz|bson)$|(^|/)dump\.rdb$`
   - SEC-SECRETS · encrypted-in-repo · path `(^|/)\.sops\.ya?ml$`; and text `^kind:\s*(SealedSecret|ExternalSecret)\s*$` in `\.ya?ml$`
   - SEC-SECRETS · secret-manager · text `resource "(aws_secretsmanager_secret|google_secret_manager_secret|azurerm_key_vault_secret|vault_[a-z_]+)"` in `\.tf$`
   - SEC-NETWORK · open-to-internet · text `0\.0\.0\.0/0` in `\.tf$`; and text `publicly_accessible\s*=\s*true` in `\.tf$`
   - SEC-NETWORK · network-policy · text `^kind:\s*NetworkPolicy\s*$` in `\.ya?ml$`
   - SEC-NETWORK · private-access · path `(^|/)(cloudflared[^/]*\.ya?ml|policy\.hujson)$`
   - SEC-PATCHING · update-bot · path `(^|/)(\.github/dependabot\.ya?ml|renovate\.json5?|\.renovaterc[^/]*)$`
   - SEC-ACCESS · ssh-config · path `(^|/)sshd_config[^/]*$`
   - SEC-BASELINES · security-policy · path `(^|/)SECURITY\.md$`
   - COST-FINOPS · budget · text `resource "(aws_budgets_budget|google_billing_budget|azurerm_consumption_budget_[a-z_]+)"` in `\.tf$`
   - COST-FINOPS · nat-gateway · text `resource "aws_nat_gateway"` in `\.tf$`
   - COST-FINOPS · cost-tooling · path `(^|/)infracost[^/]*\.ya?ml$`
   - PROC-TEAM · ownership · path `(^|/)(CODEOWNERS|catalog-info\.yaml)$`
   An entry with "and" is several signals with the same card and step; "or" is one path RegExp joined with `|`. Text RegExps use the `m` flag.
2. New examples/devops-studio/scripts/detect-platform.mjs exporting `detectPlatform(files)`: `files` is the inventory's list of `{ path, read(): string | null }` for the repo (adapt to what inventory.mjs already has; read only regular files under 256 KB, never follow symlinks, skip `node_modules`, `.git`, `vendor`, `dist`, `build`). It returns `[{ card, step, path, line }]` (line: 1-based line of the first text match, or null for a path-only match), at most 5 paths per card and step, sorted by card, step, path. Card ids must exist in cards/README.md's Index: test it.
3. inventory.mjs: each repo gets `platform` from detectPlatform. facts.d.mts declares it; add a .d.mts for each new .mjs.
Tests in a new tests/devops-studio-platform.test.ts: a temp repo with fly.toml, a Dockerfile, a k8s Deployment with `ingressClassName: nginx`, a main.tf with `backend "s3"` and `resource "aws_db_instance"`, a package.json with pino and @opentelemetry/api, and a symlinked Caddyfile gives exactly the expected card/step pairs (RUN-WHERE paas, RUN-CONTAINERS image, RUN-K8S manifests, RUN-K8S ingress-nginx-retired, IAC-TOOLS terraform, IAC-STATE remote-state, DATA-HOSTING managed-db, OBS-LOGS structured-logger, OBS-TRACING opentelemetry) and no TOPO-EDGE (symlink skipped); lines are right for text matches; every card in PLATFORM_SIGNALS is in the Index; a file in node_modules is ignored.

Files: examples/devops-studio/scripts/platform-signals.mjs, examples/devops-studio/scripts/platform-signals.d.mts, examples/devops-studio/scripts/detect-platform.mjs, examples/devops-studio/scripts/detect-platform.d.mts, examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-platform.test.ts
