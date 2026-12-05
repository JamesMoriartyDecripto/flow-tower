# DATA-HOSTING · Who runs our database: a managed service or us?

- **Area**: data
- **Owner**: data
- **Related checks**: DOP21, DOP22, DOP20, DOP24
- **Last checked**: 2026-12-04

## Short answer
Use a managed database for the engine you already use (PostgreSQL, MySQL, MongoDB, Redis or Valkey), in the
same provider and region as the app, with automated backups and point-in-time recovery switched on. With no
one whose job includes running production (`team.ops` 0, the common case), self-running a database means
nobody owns patching, failover and restores. Self-run only when one of these holds: data must stay on hardware
you control (contract or `regulated`), the managed bill is large and stable enough to pay for the people, or
the engine or extension you need is not offered managed.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Serverless or starter managed tier: Neon, Supabase, Atlas Free/Flex, a single-node DigitalOcean or similar managed database | prototype, `load` tiny, `budget` <100 | Neon Launch $0.106 per CU-hour + $0.35 per GB-month; Supabase Pro from $25; Atlas Flex $8-30/month (5 GB, 500 ops/s, MongoDB 8.0+, so mongoose 8.7+ or 9); DigitalOcean managed PostgreSQL/MySQL from $15.15, Valkey from $15 (all read 2026-12-04) | none beyond the app developers | hours |
| 2 | Managed single instance with automated backups and PITR: RDS, Cloud SQL, Azure Database, Atlas Dedicated M10, managed Redis/Valkey | first customers, `99%` | Atlas Dedicated from $56.94 (read 2026-12-04); RDS PostgreSQL db.t4g.micro about $12 plus storage (us-east-1); Cloud SQL dedicated core $0.0413 per vCPU-hour + $0.007 per GiB-hour (us-central1); Memorystore for Redis 1 GiB Basic about $36 (us-central1) (read 2026-12-05) | a developer who owns the runbook ([DATA-BACKUPS](DATA-BACKUPS.md)) | a day |
| 3 | Managed high availability: RDS Multi-AZ, Cloud SQL HA, Aurora, Atlas replica set across zones | `99.9%`, a failover in minutes is acceptable, a database outage is a paging incident | about 2x the single instance (a standby costs like the primary; illustrative). Cloud SQL HA doubles the rate: smallest HA is db-f1-micro at $0.021/hour (about $15/month, us-central1, shared core and outside the SLA); dedicated HA $0.0826 per vCPU-hour + $0.014 per GiB-hour. Memorystore for Redis 1 GiB Standard (HA) about $47/month (us-central1) (read 2026-12-05) | the managed failover heals without a human; `99.9%` around the clock also needs a business-hours response promise or a staffed rotation ([PROC-TEAM](PROC-TEAM.md)); someone who has practised a failover | days |
| 4 | Self-run on VMs: PostgreSQL with Patroni or repmgr and pgBackRest, MySQL with replication and XtraBackup, MongoDB replica set, Redis with Sentinel | data must stay on your hardware, or a large stable workload where the people already exist | VM and disk cost only; plus the people (below) | at least two people who can restore, fail over and upgrade the engine; on-call | weeks |
| 5 | Self-run on Kubernetes with an operator: CloudNativePG (PostgreSQL), vendor operators for MySQL, MongoDB, Redis | the team already runs Kubernetes in production for stateful workloads | node, volume and object storage cost; plus the people | Kubernetes **and** database skills; storage classes, volume snapshots, operator upgrades | weeks to months |

**Total cost including people** (illustrative, engineering judgement): a self-run production database with
high availability takes recurring work (minor upgrades, a major upgrade per year or two, backup checks,
restore drills, failover tests, disk growth, on-call). Count it as a share of one engineer (often 10-25% of
a person for one or two clusters) plus an on-call rotation. Compare that with the managed premium: when the
premium is smaller than that share of a salary, managed wins.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | free or near-free, backups by the provider; protect the connection string |
| Tier 1 · first customers | 2, apart from the app host | restore from any failure in hours; PITR is the defence against a bad migration or a deleted table. Self-run (on the app VM or its own) only with `budget` <100, Linux skills and a tested restore ([COST-TCO](COST-TCO.md) step 3) |
| `budget` <100 at tier 1 | 1 on a paid plan (free tiers pause, expire or have no backups), apart from the app host, plus the nightly dump ([DATA-BACKUPS](DATA-BACKUPS.md) step 2) | point-in-time recovery is the first upgrade when the budget allows |
| Tier 2 · growth | 3 | no single point of failure that matters; failover without a human |
| Tier 3 · enterprise or regulated | 3, self-run (4-5) only when residency or a contract requires it | audited change, customer-managed keys, tested recovery objectives; managed services carry the provider's certifications |
| No ops people (`team.ops` 0) | 1-3, never 4-5 | nobody to page at night for a self-run primary |
| `data` sensitive | 2 at least, encryption at rest with a customer-managed key, private network | see [DATA-LIFECYCLE](DATA-LIFECYCLE.md) |
| `lock-in: avoid` | managed **open** engine (PostgreSQL, MySQL, MongoDB, Valkey) at step 2-3 | the escape route is a dump and restore, not a rewrite; avoid proprietary-only APIs |
| `budget` >10k and a steady large workload | compare 3 with 4 on a full-cost sheet | self-run can pay off only at this scale and only with the people |

## Move up when
- A provider tier limit is hit: free projects paused (Supabase Free pauses after one week of inactivity),
  storage or connection caps, scale-to-zero cold starts visible in p99 latency: go to step 2.
- `availability` becomes `99.9%` or a contract names an RTO under one hour: go to step 3 (RDS Multi-AZ
  failovers are typically 60-120 seconds, per AWS).
- Maintenance windows or instance restarts cause customer-visible errors twice in a quarter: step 3.
- A contract or regulator requires data on hardware you control, or a key you hold outside the provider:
  step 4 or 5, or a managed service with customer-managed keys and the right region first.
- The managed bill for the database is above roughly the cost of the people a self-run needs, for six months
  in a row, and the team already has those people: evaluate step 4 (illustrative threshold).

## Do not adopt when
- Self-run (4-5) with fewer than two people able to restore it: one person on holiday is an outage you
  cannot recover. Stay managed.
- Kubernetes operators (5) when the team does not already run stateful workloads on Kubernetes: you take on
  two hard systems at once. Use step 3.
- High availability (3) at tier 0-1 when the app itself runs on one host: the database standby does not raise
  availability above the single app host. Spend on backups and restore drills first.
- A second database engine "for the right tool": every engine doubles backups, upgrades and skills. Prefer
  PostgreSQL features (JSONB, full-text search) or the engine you have until a measured need appears.
- Aurora, Spanner or a distributed SQL engine for a `small` load: higher floor price and new failure modes
  for no gain (engineering judgement).

## Minimum good setup
For any managed database:
- Same provider and region as the app; private networking or an IP allow-list, never open to `0.0.0.0/0`
  (OWASP Database Security Cheat Sheet).
- TLS required and verified by the client: PostgreSQL `sslmode=verify-full` (libpq's default `prefer` "makes
  no sense from a security point of view"; `disable`, `allow` and `prefer` do not enforce TLS, `require`
  encrypts without checking the server). Drivers differ: Prisma 6's engine knows only `disable`, `prefer`
  and `require` and accepts any certificate unless `sslaccept=strict` is set (the CA in `sslcert`); Prisma 7
  goes through node-postgres, which takes `sslmode=verify-full` with the CA in `sslrootcert`; MySQL `require_secure_transport=ON` on the server and
  `--ssl-mode=VERIFY_IDENTITY` on clients, MongoDB `tls=true` or `mongodb+srv` (DOP21).
  With libpq 16+ clients (psql, psycopg, libpq-based drivers), `sslrootcert=system` trusts the OS CA store and
  forces `verify-full`. Behind the Cloud SQL or AlloyDB Auth Proxy or a language connector, `sslmode=disable`
  on the driver is expected: the proxy or connector encrypts (TLS 1.3, mTLS for AlloyDB) and authorizes with
  IAM; keep the proxy on localhost or a sidecar.
- One database user per service with least privilege; the admin user is never in the app's environment
  (MongoDB security checklist; OWASP).
- Automated backups on, PITR on, retention at least 7 days ([DATA-BACKUPS](DATA-BACKUPS.md)). On RDS the console default is 7
  days and the API or CLI default is 1 day: set it explicitly in infrastructure code.
- Deletion protection on, and a final snapshot on delete; on RDS, automated backups are deleted with the
  instance unless "retain automated backups" is chosen.
- Encryption at rest on at creation: on RDS it cannot be turned on later except through an encrypted snapshot
  copy and a restore.
- The database is defined in infrastructure code (Terraform/OpenTofu, Pulumi) with these settings, so a
  restore into a new instance gets the same configuration (DOP20).

```hcl
# Terraform, AWS RDS: the settings that matter (illustrative values)
resource "aws_db_instance" "main" {
  engine                     = "postgres"
  instance_class             = "db.t4g.small"
  storage_encrypted          = true
  backup_retention_period    = 14
  deletion_protection        = true
  skip_final_snapshot        = false
  delete_automated_backups   = false
  publicly_accessible        = false
  multi_az                   = false # true at tier 2
  auto_minor_version_upgrade = true
}
```

Self-run (step 4) adds: a supervised service under a dedicated OS user, `listen_addresses` or `bindIp` on the
private interface only, a backup tool with PITR (pgBackRest, WAL-G, XtraBackup, Ops Manager or filesystem
snapshots for MongoDB), an alert on backup age, and a written failover and restore runbook.

**Write durability** (DOP24): keep the engine defaults that make a commit durable, and use transactions where
several rows or documents must change together (money, stock, state machines). A capacity limit (seats,
stock, bookings) holds only when the check and the write are one step: a conditional update of the counter
and the booking insert in one transaction, or one document that holds both. A unique index stops the same
person booking twice; it does not stop overbooking. See
[DATA-SCALING](DATA-SCALING.md) for the per-engine settings.

**User files** (uploads, exports) live in a private object storage bucket, never on the app host's disk or
in the database: see [DATA-FILES](DATA-FILES.md).

## Automate
- Step 1-3: the instance, parameters, users and network rules in IaC; backup retention and deletion
  protection checked in CI (`terraform plan` review, policy as code with Checkov or tfsec).
- Minor version upgrades: let the provider apply them in the maintenance window.
- Leave manual on purpose: major version upgrades (test on a restored copy first), failover tests (scheduled,
  with someone watching), and deleting an instance.

## Where to look
- **In the repo**: connection strings and their env names (`DATABASE_URL`, `MONGODB_URI`, `REDIS_URL`,
  `mongodb+srv://`, `postgres://`, `mysql://`, `rediss://`); `docker-compose*.yml` with `postgres:`,
  `mysql:`, `mongo:`, `redis:` or `valkey:` images (self-run if used in production); IaC resources
  `aws_db_instance`, `aws_rds_cluster`, `google_sql_database_instance`, `azurerm_postgresql_flexible_server`,
  `mongodbatlas_cluster` / `mongodbatlas_advanced_cluster`, `aws_elasticache_*`; Kubernetes `kind: Cluster`
  with `apiVersion: postgresql.cnpg.io/v1`, `StatefulSet` running a database image; `supabase/config.toml`,
  `neon` in CI; `patroni.yml`, `pgbackrest.conf`, `postgresql.conf`, `my.cnf`, `mongod.conf`, `redis.conf`.
- **Outside the repo** (read-only): `aws rds describe-db-instances --query
  "DBInstances[].{id:DBInstanceIdentifier,multiAZ:MultiAZ,enc:StorageEncrypted,ret:BackupRetentionPeriod,public:PubliclyAccessible,delProt:DeletionProtection}"`;
  `gcloud sql instances describe <name>`; `atlas clusters describe <name>`; `kubectl get clusters.postgresql.cnpg.io -A`;
  on a host: `SHOW ssl;` and `SELECT version();` in psql, `SHOW VARIABLES LIKE 'require_secure_transport';`
  in MySQL, `db.version()` and `db.adminCommand({getCmdLineOpts:1})` in mongosh, `INFO server` in Redis.

## Operate it
- **Failover** (step 3): connections drop, typically for 60-120 s on RDS Multi-AZ and longer with large
  transactions to recover; clients that cache DNS keep failing (AWS advises
  a JVM DNS TTL of no more than 60 seconds). First response: confirm the provider's "failover completed"
  event, restart app instances that do not reconnect, then review retry settings.
- **Storage full**: writes fail; RDS stops automated backups while the instance is in `storage_full`. Turn on
  storage autoscaling or alert at 80% disk.
- **Connection limit reached**: see [DATA-SCALING](DATA-SCALING.md).
- **Provider incident in the region**: restore from a cross-region copy ([DATA-BACKUPS](DATA-BACKUPS.md)) or wait; decide in
  advance which, per the RTO.
- **Self-run primary lost**: follow the failover runbook; never promote a replica without checking its lag,
  and fence the old primary so two primaries never accept writes.
- **End of life of the engine version**: PostgreSQL 15 reaches end of life on 2027-11-11, MongoDB 7.0 on
  2027-08-31 (vendor schedules, read 2026-12-04); plan the major upgrade a quarter ahead.

## Cost levers
- Right-size the instance from measured CPU and memory over a month; burstable classes for tiny loads.
- Scale to zero (Neon, serverless tiers) for preview and staging databases, never for production with a
  latency SLO.
- Reserved or committed-use pricing once the size is stable for a year (to verify per provider).
- High availability only where the tier needs it; staging needs none.
- Backup storage: RDS gives free backup storage equal to the provisioned database storage per region;
  extra manual snapshots and long retention are billed.
- Data transfer: keep app and database in one region and zone group; cross-region replicas bill traffic.

## Sources
- [Prisma 6 PostgreSQL connector](https://www.prisma.io/docs/orm/v6/overview/databases/postgresql) · Prisma · `sslmode` disable/prefer/require, `sslaccept` default `accept_invalid_certs` (read 2026-12-05)
- [pg-connection-string](https://github.com/brianc/node-postgres/blob/master/packages/pg-connection-string/README.md) · node-postgres · `sslmode=verify-full`, `sslrootcert` (read 2026-12-05)
- [Amazon RDS Multi-AZ DB instance failover](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html) · AWS · failovers typically 60-120 s, DNS TTL advice (read 2026-12-04)
- [Multi-AZ DB instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html) · AWS · standby does not serve reads, extra write latency (read 2026-12-04)
- [RDS backup retention period](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html) · AWS · 0-35 days, console default 7, API default 1 (read 2026-12-04)
- [Introduction to RDS backups](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.html) · AWS · backups deleted with the instance, free allowance, `storage_full` (read 2026-12-04)
- [Encrypting Amazon RDS resources](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) · AWS · encryption only at creation (read 2026-12-04)
- [Neon pricing](https://neon.com/pricing) · Neon · plan prices, history window (read 2026-12-04)
- [Supabase pricing](https://supabase.com/pricing) · Supabase · plan prices, pausing, PITR add-on (read 2026-12-04)
- [MongoDB Atlas pricing](https://www.mongodb.com/pricing) · MongoDB · Free, Flex, Dedicated prices; Flex $8-30 by ops/s (read 2026-12-05)
- [Atlas Flex limitations](https://www.mongodb.com/docs/atlas/reference/flex-limitations/) · MongoDB · 5 GB, 500 ops/s, MongoDB 8.0 or later (read 2026-12-05)
- [Mongoose compatibility](https://mongoosejs.com/docs/compatibility.html) · Mongoose · MongoDB 8.x needs mongoose `^8.7.0` or `^9.0.0` (read 2026-12-05)
- [AWS Price List, Amazon RDS us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-1/index.json) · AWS · db.t4g.micro instance-hours, gp3 storage (read 2026-12-05)
- [Cloud SQL pricing](https://cloud.google.com/sql/pricing) · Google Cloud · per vCPU and GiB rates, HA rates, shared-core instances outside the SLA (read 2026-12-05)
- [Memorystore for Redis pricing](https://cloud.google.com/memorystore/docs/redis/pricing) · Google Cloud · Basic and Standard per GiB-hour, us-central1 (read 2026-12-05)
- [PostgreSQL 16 release notes](https://www.postgresql.org/docs/release/16.0/) · PostgreSQL · libpq `sslrootcert=system` implies `verify-full` (read 2026-12-05)
- [libpq connection parameters (16)](https://www.postgresql.org/docs/16/libpq-connect.html) · PostgreSQL · `sslrootcert=system` (read 2026-12-05)
- [Connect using the Cloud SQL Auth Proxy](https://docs.cloud.google.com/sql/docs/postgres/connect-auth-proxy) · Google Cloud · `sslmode=disable` with the proxy, which encrypts (read 2026-12-05)
- [Cloud SQL language connectors](https://docs.cloud.google.com/sql/docs/postgres/connect-connectors) · Google Cloud · encryption and IAM authorization without managing certificates (read 2026-12-05)
- [AlloyDB Auth Proxy overview](https://docs.cloud.google.com/alloydb/docs/auth-proxy/overview) · Google Cloud · mutual TLS 1.3, IAM authorization (read 2026-12-05)
- [DigitalOcean managed databases pricing](https://www.digitalocean.com/pricing/managed-databases) · DigitalOcean · entry prices (read 2026-12-04)
- [CloudNativePG](https://cloudnative-pg.io/) · CloudNativePG project · operator, failover, PITR from object store (read 2026-12-04)
- [OWASP Database Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Database_Security_Cheat_Sheet.html) · OWASP · network isolation, TLS, one account per application (read 2026-12-04)
- [MongoDB security checklist](https://www.mongodb.com/docs/manual/administration/security-checklist/) · MongoDB · access control, TLS, least privilege (read 2026-12-04)
- [libpq SSL support](https://www.postgresql.org/docs/current/libpq-ssl.html) · PostgreSQL · `sslmode` table, `prefer` default (read 2026-12-04)
- [MySQL 8.4 encrypted connections](https://dev.mysql.com/doc/refman/8.4/en/using-encrypted-connections.html) · Oracle · `require_secure_transport`, `VERIFY_IDENTITY` (read 2026-12-04)
- [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/) · PostgreSQL · supported versions and end-of-life dates (read 2026-12-04)
- [MongoDB lifecycle schedules](https://www.mongodb.com/legal/support-policy/lifecycles) · MongoDB · end-of-life dates (read 2026-12-04)
