# DATA-BACKUPS · How do we back up the data, and how do we know a restore works?

- **Area**: data
- **Owner**: data
- **Related checks**: DOP22, DOP31, DOP36
- **Last checked**: 2026-12-04

## Short answer
Turn on the provider's automated backups with point-in-time recovery (PITR), keep at least 7 days, add one
copy outside the database's account or region, and restore it into a scratch instance on a schedule with a
check that the data is there. A backup that has never been restored is a hope, not a backup ("No one really
wants to make backups; what people really want are restores", Google SRE book). Replication and high
availability are not backups: they copy a `DROP TABLE` to every node within seconds. What changes the answer:
the recovery objectives you promise (RPO, RTO), `regulated` (DORA asks for periodic tests and a segregated
restore environment), and ransomware risk (immutable copies).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Provider automated backups + PITR, default retention | any managed database with real data (tier 0-1) | included up to a free allowance (RDS: backup storage equal to provisioned storage per region); Supabase PITR $100 per 7 days of retention (read 2026-12-04) | none | minutes |
| 2 | Step 1 + a nightly logical dump (`pg_dump -Fc`, `mysqldump --single-transaction`, `mongodump`, an RDB copy) to object storage in another account, encrypted | first customers; protects against losing the provider account or the instance's own backups | object storage for a few dumps: a few dollars | a developer; a scheduled job | a day |
| 3 | Step 2 + an automated restore drill (weekly or monthly) with data checks and an alert on failure or backup age | `99.9%`, a stated RTO, several services depend on the data | a scratch instance for an hour per drill | someone who owns the drill and its alert | days |
| 4 | Immutable and segregated copies: S3 Object Lock for files and dumps in S3, AWS Backup Vault Lock (compliance mode) for RDS snapshots and their cross-account copies, Atlas Backup Compliance Policy, Cloud SQL enhanced backups in a vault, cross-region copy, restore into an isolated account | the separate-account, object-locked copy from tier 2 and for `data` sensitive ([INC-DR](INC-DR.md) step 3); the full step at tier 3, `regulated`, ransomware in the threat model | storage of the locked copies; cross-region transfer | security and data owners agree retention; separation of duties | weeks |
| Self-run | Physical backups with WAL or binlog archiving: pgBackRest or WAL-G (PostgreSQL), XtraBackup or MySQL Enterprise Backup + binlogs (MySQL), Ops Manager or filesystem snapshots (MongoDB), RDB + AOF copies (Redis); CloudNativePG with the Barman Cloud plugin on Kubernetes | you self-run ([DATA-HOSTING](DATA-HOSTING.md) step 4-5) | object storage and the people | someone who has restored it this quarter | days to weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype, no real data | 1 | seed scripts rebuild the data; only real data needs backups |
| Tier 0 with any real user data | 1 + one manual restore test | DOP22 is a blocker as soon as real data exists |
| Tier 1 · first customers | 2, plus a restore drill each quarter | recover from any failure in hours, including a lost account |
| Tier 2 · growth | 3 + a copy in a separate account with separate credentials and object lock (from 4) | measured RTO; an alert when a backup is late or a drill fails; one stolen key cannot delete production and backups ([INC-DR](INC-DR.md)) |
| `data` sensitive | 2 + the separate-account, object-locked copy (from 4), at tier 1 too | same rule as [INC-DR](INC-DR.md): encrypted, separate credentials, immutable retention |
| Tier 3 · enterprise or regulated | 4 | DORA Art. 12: periodic testing, restore on systems "physically and logically segregated from the source"; GDPR Art. 32(1)(c)-(d): restore availability in a timely manner and test regularly |
| Redis or Valkey used only as a cache | none | rebuild from the source of truth; note it in the runbook |
| Redis used as a primary store (sessions that matter, queues, counters) | AOF `everysec` + RDB copies off the host, or a managed tier with persistence | default AOF policy can lose about one second of writes |

## Move up when
- Real customer data lands in the database: step 1 is not enough without one restore test (DOP22).
- Someone asks "how long would a restore take?" and nobody knows: run a drill and write the number down (step 3).
- The database grows past what a nightly logical dump restores within the RTO (the restore time of the last
  drill is above half the RTO): switch the off-site copy to physical backups or provider snapshot copies.
- A contract or regulation names an RPO/RTO, or `regulated` is DORA, PCI DSS or HIPAA: step 3 at least,
  step 4 for financial entities under DORA and their ICT providers that hold the data.
- Ransomware or a compromised admin credential is in the risk register: immutable copies (step 4).

## Do not adopt when
- A second backup product on top of a managed service's PITR at tier 0: it adds a job to watch and gives
  little. Do one restore test of the provider's backups instead.
- Long retention "just in case" for personal data: backups hold personal data too; keep only what the
  retention policy allows ([DATA-LIFECYCLE](DATA-LIFECYCLE.md)).
- Logical dumps as the only backup of a large database: `mongodump` is documented for "small MongoDB
  deployments" and has no PITR; `pg_dump` "cannot be used as part of a continuous-archiving solution".
- Restoring a drill into the production account or network: a restore must never be able to overwrite
  production or send email to real users.

## Minimum good setup
**Recovery objectives first** (one line in the runbook): RPO (how much data we can lose) and RTO (how long we
can be down). Illustrative defaults: tier 1 RPO 24 h for the off-site copy and minutes for PITR, RTO 4 h;
tier 2 RPO 5 min, RTO 1 h.

**Per engine**
- **PostgreSQL** (self-run): base backup + continuous WAL archiving gives PITR. Set `wal_level=replica`,
  `archive_mode=on`, an `archive_command` or `archive_library` that returns zero only on success and never
  overwrites, and `archive_timeout` of "a minute or so". Test archiving before the first base backup. Back up
  config files and roles separately (`pg_dumpall --globals-only`). If archiving fails, `pg_wal/` grows until
  the disk fills and the server stops: alert on `pg_stat_archiver.failed_count` and archive age. Use
  pgBackRest (current 2.60.1, checksums every file, encrypts the repository, several repositories) or WAL-G
  rather than scripts. `pg_verifybackup` checks a `pg_basebackup` against its manifest but, per its docs,
  you "should still perform test restores".
- **MySQL**: `mysqldump --single-transaction` for InnoDB without locks, or physical backups (MySQL Enterprise
  Backup, Percona XtraBackup); binary logging (on by default in 8.4) for point-in-time recovery with
  `mysqlbinlog` replay from the last full backup.
- **MongoDB**: Atlas Cloud Backup (M10+) with continuous backup for PITR and snapshot distribution to other
  regions; self-run: Ops Manager/Cloud Manager, or filesystem snapshots with the journal on the same volume.
  `mongodump` only for small deployments; on a live replica set it is a single point in time only with
  `--oplog`, which needs a full dump (not `--db` or `--collection`) and does not work on a sharded cluster.
  Atlas Flex keeps one daily snapshot for 8 days and has no point-in-time restore (M10 and up); keep the
  nightly dump either way.
- **Redis/Valkey**: RDB files are safe to copy while the server runs; Redis docs suggest hourly snapshots for
  48 hours, daily ones for a month or two, and at least one copy a day outside the machine. Redis 8.10+ has
  the `BACKUP START/SEAL` family for a consistent BASE + INCR backup. Managed: turn on the provider's
  snapshots.
- **Managed SQL**: RDS retention 0-35 days (0 disables backups; set it in IaC, the API default is 1 day);
  Cloud SQL keeps 1-365 automated backups and, after an instance is deleted, deletes them on a rolling basis:
  enable a final backup or enhanced backups. Supabase Pro keeps 7 days of daily backups; PITR is an add-on
  with an RPO of about two minutes; physical backups are not downloadable, so take your own `pg_dump` for the
  off-site copy.

**Off-site and encryption**: the copy lives in another account (or provider) and ideally another region, with
credentials that can only reach the backup bucket (some stores have no write-only key: Cloudflare R2 object
tokens always include read and list, so add object lock or versioning against deletion), encryption at rest (provider KMS or `age`/`gpg` before upload),
and the decryption key stored where losing the main account does not lose it. Immutable: S3 Object Lock in
compliance mode cannot be deleted by any user, "including the root user", until retention expires. RDS
snapshots are not S3 objects: lock them with AWS Backup Vault Lock in compliance mode. RDS automated backups
and snapshots taken outside AWS Backup are not covered by any lock.

**Restore drill** (step 3), the proof that a restore works:
```bash
# illustrative: restore last night's dump into a scratch database and check it
set -euo pipefail
createdb restore_check
pg_restore --no-owner -d restore_check -j 4 "$DUMP_FILE"
psql -d restore_check -Atc "select count(*) from orders where created_at > now() - interval '2 days'" \
  | awk '$1 < 1 { exit 1 }'            # fresh data is present
psql -d restore_check -Atc "select max(created_at) from orders"   # record the effective RPO
dropdb restore_check
```
Record in the runbook: date, backup used, time to restore (the measured RTO), the newest row found (the
measured RPO), who ran it. Managed: restore to a new instance at a point in time (`aws rds
restore-db-instance-to-point-in-time`, Atlas or Cloud SQL restore to a new cluster), run the same checks,
delete it.

## Automate
- Step 1: backups by the provider; retention and PITR set in IaC.
- Step 2: the dump job in CI on a schedule, the platform's scheduler, or a systemd timer on a VM, with a heartbeat to a dead man's switch
  (Healthchecks.io or the monitoring tool) so a missed backup raises an alert (DOP36).
- Step 3: the restore drill as a scheduled pipeline that fails loudly; an alert on backup age (newest backup
  older than 26 h for daily, or WAL archive older than 15 min; illustrative).
- Leave manual on purpose: a full disaster-recovery exercise once or twice a year with the runbook only, by
  someone who did not write it; deleting or shortening retention of locked backups.

## Where to look
- **In the repo**: `pgbackrest.conf`, `.walg.json` or `WALG_*` env, `archive_command` in `postgresql.conf`,
  `scripts/backup*`, `*backup*.sh`, `*restore*.sh`, cron or systemd `*.timer` units running `pg_dump`,
  `mysqldump`, `mongodump`, `redis-cli --rdb` or `BGSAVE`; CI workflows with `schedule:` that dump or restore;
  IaC keys `backup_retention_period`, `backup_window`, `copy_tags_to_snapshot`, `delete_automated_backups`,
  `point_in_time_recovery_enabled`, `backup_configuration`, `aws_backup_plan`, `aws_backup_vault_lock_configuration`,
  `object_lock_configuration`, `mongodbatlas_cloud_backup_schedule`, `pit_enabled`; CloudNativePG
  `ScheduledBackup` and `ObjectStore` (`barmancloud.cnpg.io`); a runbook naming RPO, RTO and the last drill.
- **Outside the repo** (read-only): `aws rds describe-db-instances` (`BackupRetentionPeriod`,
  `LatestRestorableTime`), `aws rds describe-db-snapshots`, `gcloud sql backups list --instance <name>`,
  `atlas backups snapshots list <cluster>`, `pgbackrest info`, `SELECT * FROM pg_stat_archiver;`,
  `INFO persistence` in Redis (`rdb_last_bgsave_status`, `rdb_last_save_time`), the object storage listing of
  the off-site bucket (newest object date).

## Operate it
- **Backup job silently stopped**: no alert, discovered at restore time. First response: the heartbeat alert
  (above); check the newest backup date weekly until it exists.
- **WAL archive failing** (self-run PostgreSQL): `pg_wal` grows, then the server stops when the disk fills.
  Fix the archive target, watch `pg_stat_archiver`, free space only by fixing archiving, never by deleting WAL
  by hand.
- **Bad migration or deleted rows**: restore to a point just before it into a new instance, copy the affected
  rows back; never restore over production in place.
- **Restore slower than the RTO**: the drill shows it first; move to physical backups, parallel restore
  (`pg_restore -j`), or a warm standby.
- **Provider account lost or compromised**: restore from the off-site copy into a new account; this is why the
  copy's credentials and keys live elsewhere.
- **Erasure requests after a restore**: re-apply the deletions recorded since the backup ([DATA-LIFECYCLE](DATA-LIFECYCLE.md)).

## Cost levers
- Retention: keep daily backups for the PITR window and fewer, older copies (weekly, monthly) for longer;
  each extra day of PITR costs storage (Supabase: $100 per 7 days).
- Compression (zstd or lz4 in pgBackRest; `-Fc` dumps are compressed by default).
- Object storage lifecycle rules to cheaper classes for copies older than 30 days (watch minimum storage
  durations).
- Run drills on the smallest instance that restores within the RTO, and delete it after.
- Back up from a replica (MySQL docs describe it) to keep load off the primary.

## Sources
- [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/) · MongoDB · `--oplog` for a point-in-time dump, its limits (read 2026-12-05)
- [R2 API tokens](https://developers.cloudflare.com/r2/api/tokens/) · Cloudflare · four permission sets, none write-only (read 2026-12-05)
- [Continuous archiving and PITR](https://www.postgresql.org/docs/current/continuous-archiving.html) · PostgreSQL 19 docs · WAL archiving, `archive_timeout`, testing, `pg_wal` full (read 2026-12-04)
- [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) · PostgreSQL · consistent dumps, formats, `pg_dumpall` for globals (read 2026-12-04)
- [pg_verifybackup](https://www.postgresql.org/docs/current/app-pgverifybackup.html) · PostgreSQL · what it checks, still test restores (read 2026-12-04)
- [pgBackRest](https://pgbackrest.org/) · pgBackRest project · version 2.60.1, checksums, encryption, repositories (read 2026-12-04)
- [MySQL 8.4 backup methods](https://dev.mysql.com/doc/refman/8.4/en/backup-methods.html) · Oracle · mysqldump, binlog incrementals, replicas, snapshots (read 2026-12-04)
- [MySQL 8.4 point-in-time recovery](https://dev.mysql.com/doc/refman/8.4/en/point-in-time-recovery.html) · Oracle · full backup then incremental replay (read 2026-12-04)
- [MongoDB backup methods](https://www.mongodb.com/docs/manual/core/backups/) · MongoDB · methods, `mongodump` limits (read 2026-12-04)
- [Atlas Cloud Backup overview](https://www.mongodb.com/docs/atlas/backup/cloud-backup/overview/) · MongoDB · M10+, Backup Compliance Policy, snapshot distribution (read 2026-12-04)
- [Flex cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/flex-cluster-backup/) · MongoDB · one daily snapshot, last 8 kept, no point-in-time restore (read 2026-12-05)
- [AWS Backup Vault Lock](https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html) · AWS · compliance and governance modes, grace time of at least 3 days (read 2026-12-05)
- [AWS Backup for Amazon RDS](https://docs.aws.amazon.com/aws-backup/latest/devguide/rds-backup.html) · AWS · which RDS snapshots AWS Backup manages (read 2026-12-05)
- [AWS Backup point-in-time recovery](https://docs.aws.amazon.com/aws-backup/latest/devguide/point-in-time-recovery.html) · AWS · continuous backups are not copied; a snapshot is (read 2026-12-05)
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) · Redis · RDB, AOF, backup schedule, BACKUP command family (read 2026-12-04)
- [RDS backup retention period](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html) · AWS · 0-35 days, defaults (read 2026-12-04)
- [Introduction to RDS backups](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.html) · AWS · free allowance, deletion behaviour (read 2026-12-04)
- [Cloud SQL backups](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/backups) · Google Cloud · 1-365 backups, enhanced backups, deleted instances (read 2026-12-04)
- [Supabase database backups](https://supabase.com/docs/guides/platform/backups) · Supabase · daily retention per plan, PITR RPO (read 2026-12-04)
- [Supabase pricing](https://supabase.com/pricing) · Supabase · PITR add-on price (read 2026-12-04)
- [Barman Cloud Plugin](https://cloudnative-pg.io/plugin-barman-cloud/docs/intro/) · CloudNativePG · object-store backups and PITR on Kubernetes (read 2026-12-04)
- [S3 Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html) · AWS · WORM, compliance vs governance mode (read 2026-12-04)
- [Data integrity: what you read is what you wrote](https://sre.google/sre-book/data-integrity/) · Google SRE book · restores over backups, test recovery, replication is not a backup (read 2026-12-04)
- [Regulation (EU) 2022/2554 (DORA), Art. 12](https://eur-lex.europa.eu/eli/reg/2022/2554/oj) · EUR-Lex · backup policies, periodic testing, segregated restore (read 2026-12-04)
- [Regulation (EU) 2016/679 (GDPR), Art. 32](https://eur-lex.europa.eu/eli/reg/2016/679/oj) · EUR-Lex · timely restore, regular testing (read 2026-12-04)
