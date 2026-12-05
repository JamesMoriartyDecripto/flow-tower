# DATA-LIFECYCLE · How long do we keep each kind of data, and how do we delete and protect it?

- **Area**: data
- **Owner**: data
- **Related checks**: DOP37, DOP25, DOP21, DOP17, DOP29
- **Last checked**: 2026-12-04

## Short answer
Write a short table of data classes (accounts, orders, logs, sessions, uploads, analytics) with a retention
period and a reason for each, and make the database enforce it: TTL indexes, expiring keys, dropped
partitions, or a scheduled delete job. Erase a user's personal data within the GDPR's one month, everywhere
it lives, and record the request so it can be re-applied after a restore. Keep production personal data out
of development and staging: use synthetic or masked data. Encrypt every connection with a verified
certificate and every disk at rest; add field-level encryption only for fields that must stay unreadable to
someone with database access. What changes the answer: `data` personal or sensitive, `regulated`, and
legal retention duties (invoices, audit logs) that override deletion.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Baseline: TLS verified on every connection, encryption at rest on (provider default or disk encryption), no personal data in logs, seed data for dev | any data, any tier | none | a developer | hours |
| 2 | Retention table + automatic expiry (TTL indexes, Redis `EXPIRE`, a nightly delete job) + an erasure procedure | real users (`data` personal), tier 1 | none | a developer and whoever answers privacy requests | days |
| 3 | Lifecycle by design: partitions dropped by age, archive to cheaper storage, masked copies for staging (PostgreSQL Anonymizer, Neon schema-only branches, a masking job), erasure tracked and re-applied after restores | tier 2, large tables, several services holding personal data | archive storage; a masking job | a data owner; someone who keeps the data map current | weeks |
| 4 | Field-level protection: application-side encryption of named fields (MongoDB Queryable Encryption or CSFLE, envelope encryption with a KMS), customer-managed keys, crypto-shredding by per-tenant or per-user key | tier 3, or named fields at tier 1-2 that must stay unreadable to someone with database or backup access; insider or DBA access in the threat model | KMS keys and requests (to verify per provider) | security and data owners; key management runbook | weeks to months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | no real data yet: seed scripts; protect any real data as tier 1 |
| Tier 1 · first customers | 2 | GDPR Art. 5(1)(e) storage limitation and Art. 17 erasure apply from the first EU user |
| Tier 2 · growth | 3 | deletions cheap at scale; staging without production personal data (DOP17) |
| Tier 3 · enterprise or regulated | 3 + 4 for the named fields | defence in depth, customer-managed keys, audit of who decrypted what |
| `data` sensitive, tier 1-2 | 2 + encryption at rest with a customer-managed key + access logging; 4 only for named fields | field-level encryption breaks queries (Do not adopt); keep card numbers off-site with the payment provider's hosted page and hash credentials, so few fields are left to encrypt |
| `data` sensitive, tier 3 | 3 + 4 for the named fields | disk encryption does not protect against someone with database or backup access (DOP25) |
| `data` public or internal only | 1 | retention still matters for cost, not for privacy |
| Logs and analytics with user identifiers | 2 with short retention (for example 30-90 days, illustrative) | logs are often the largest copy of personal data |

## Move up when
- The first real EU user signs up: step 2 (a retention table and an erasure procedure; GDPR Art. 12(3) gives
  one month to answer a request, extendable by two months "where necessary").
- A deletion job runs for hours, or a table larger than the server's memory is mostly old rows: partition by
  time and drop partitions (step 3).
- Developers ask for "a copy of production" to debug: provide a masked copy or a schema-only branch instead
  (step 3).
- A customer contract, an auditor or a regulator asks who can read card, health or identity data: step 4 for
  those fields.
- A key compromise or a DBA leaving would expose sensitive fields in clear: step 4.

## Do not adopt when
- Field-level encryption for every column: it breaks indexing, sorting and most queries; MongoDB notes that
  Queryable Encryption also redacts diagnostics. Encrypt only the fields that need it.
- Building your own crypto: use the driver's or the KMS's envelope encryption (AES-GCM, keys separate from
  data, per OWASP).
- Soft delete (`deleted_at`) as the erasure of personal data: the data is still there. It is fine as an undo
  window, followed by a hard delete or anonymisation within the retention period.
- Editing backups to remove one person: the EDPB notes it "might not always be advisable to modify or delete
  information from back-ups"; keep backups short-lived and re-apply erasures on restore instead.
- Indefinite retention "for analytics": aggregate or anonymise, then delete the raw records.

## Minimum good setup
**Retention table** (in the repo, for example `docs/data-retention.md`; illustrative periods, the legal ones
come from the company's counsel):

| Class | Where | Retention | Mechanism | Legal basis or reason |
|---|---|---|---|---|
| Sessions, tokens, OTP | Redis, `sessions` | hours to 30 days | `EXPIRE`, TTL index | needed only while valid |
| Application logs with user ids | log store | 30-90 days | log store retention | debugging, security |
| Accounts | `users` | while active + grace period | erasure job on close | contract |
| Orders and invoices | `orders` | legal accounting period (country specific, to verify) | anonymise customer fields after that | legal obligation (GDPR Art. 17(3)(b)) |
| Backups | provider, off-site | 7-35 days | provider retention, lifecycle rules | recovery |

**Expiry per engine**
- MongoDB: `db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 2592000 })`. The TTL task runs
  every 60 seconds with no guarantee of immediate deletion; documents without the date field never expire;
  creating a TTL index on a big collection starts a heavy delete, so do it off-peak.
- Redis/Valkey: `SET key value EX 3600` or `EXPIRE`; `SET` without `EX` clears an existing TTL, so set it on
  every write.
- PostgreSQL/MySQL: no built-in TTL; a scheduled batched delete (`DELETE ... WHERE created_at < now() -
  interval '90 days'` in batches) or, for large tables, time partitions dropped with `DROP TABLE` or `DETACH
  PARTITION CONCURRENTLY` ("far faster than a bulk operation" and no `VACUUM` overhead).

**Erasure (GDPR Art. 17)**: one function or job that deletes or anonymises a user across every store (main
database, search index, cache, object storage, analytics, third parties); a log of erasure requests (user id
hash, date, done) kept apart from the data; after any restore, replay that log before opening traffic. The
EDPB 2025 enforcement report asks controllers to "verify that erasure has been carried out and be able to
demonstrate such erasure" and found many excluded backups without justification.

**Non-production data**: development and CI use seed or synthetic data; staging uses synthetic or masked data
(DOP17). Masking options: PostgreSQL Anonymizer (static masking, dynamic masking, anonymous dumps), a
masking script on a restored copy, Neon schema-only branches. Production credentials never reach
non-production.

**In transit**: PostgreSQL `sslmode=verify-full`; MySQL `require_secure_transport=ON` and
`--ssl-mode=VERIFY_IDENTITY`; MongoDB TLS for clients and between members; Redis `rediss://` with TLS on
managed services. The defaults (`prefer`, `PREFERRED`) fall back or skip verification.

**At rest**: provider encryption on at creation (RDS cannot add it later without a snapshot copy and
restore); WiredTiger encryption or disk encryption (dm-crypt) when self-run; backups encrypted too.

**Field-level** (step 4): envelope encryption, a data key per tenant or record wrapped by a KMS key; the
KMS key is never in the app's environment as plain text. Deleting a user's or tenant's data key makes all
copies, backups included, unreadable (crypto-shredding: engineering judgement; check with counsel whether it
counts as erasure). MongoDB Queryable Encryption supports equality, range, prefix, suffix and substring
queries on encrypted fields.

**Keys**: if a KMS key is disabled, an encrypted RDS instance becomes inaccessible after about two hours and
terminal after seven days; restrict who can disable or schedule deletion of database keys.

## Automate
- Step 1: TLS and encryption flags in IaC and in the connection-string check (DOP21); a log redaction step
  (DOP29).
- Step 2: TTL indexes and expiry in migrations; the delete job on a scheduler with a heartbeat; a test that
  the erasure function covers every table that holds a user id.
- Step 3: partition creation and drop (pg_partman or a scheduled job); the masked staging refresh as a
  pipeline; replay of the erasure log in the restore runbook.
- Leave manual on purpose: changing a retention period (a data owner decides), legal holds, deleting a KMS
  key.

## Where to look
- **In the repo**: `expireAfterSeconds`, `createIndex(` with TTL, `EXPIRE`, `SETEX`, `EX ` options,
  `deleted_at`/`deletedAt`, `PARTITION BY RANGE`, `pg_partman`, cron jobs named `*purge*`, `*cleanup*`,
  `*retention*`, `*erase*`, `*gdpr*`; a retention or data-map doc (`docs/*retention*`, `*privacy*`,
  `ROPA*`); seed and fixture files (`seed*`, `fixtures/`), masking configs (`anon` rules, `SECURITY LABEL FOR
  anon`); `sslmode=`, `ssl-mode`, `tls=true`, `rediss://` in connection strings; `storage_encrypted`,
  `kms_key_id`, `encryption_at_rest`; CSFLE/QE (`autoEncryption`, `encryptedFields`, `mongodb-client-encryption`),
  KMS SDK calls (`kms.encrypt`, `GenerateDataKey`); dumps of production in the repo (`*.dump`, `*.sql.gz`,
  `*.bson`, `dump.rdb`): a finding.
- **Outside the repo** (read-only): `db.collection.getIndexes()` for TTL indexes; `TTL key` on sample Redis
  keys; `SHOW ssl;` and `SELECT ssl, count(*) FROM pg_stat_ssl GROUP BY ssl;`; `SHOW STATUS LIKE
  'Ssl_cipher';` in MySQL; `aws rds describe-db-instances --query "DBInstances[].[DBInstanceIdentifier,StorageEncrypted,KmsKeyId]"`;
  the age of the oldest row in time-based tables (`SELECT min(created_at) FROM events;`).

## Operate it
- **Erasure request**: run the erasure job, record it, confirm within one month; check third parties.
- **Restore from backup**: replay the erasure log before traffic returns ([DATA-BACKUPS](DATA-BACKUPS.md)).
- **TTL not deleting**: documents lack the date field or it is not a date; check the index and sample
  documents; on replica sets only the primary deletes.
- **Delete job falls behind**: rows keep growing; batch smaller, run more often, or move to partitions.
- **Personal data found in logs or a staging copy**: treat as an incident: purge, rotate, find the path,
  assess whether a breach notification applies (security owner).
- **KMS key disabled by mistake**: re-enable within the recovery window; restrict key admin rights after.
- **Certificate rotation** on a managed database: clients with pinned old CA bundles fail to connect; keep
  the CA bundle in config, not in code.

## Cost levers
- Deleting expired data cuts storage, backup size and restore time at once.
- Dropping partitions costs nearly nothing; mass `DELETE` costs I/O and vacuum.
- Archive cold data to object storage (Parquet or compressed dumps) instead of keeping it on database disks.
- Field-level encryption adds KMS requests and CPU: limit it to the named fields, cache data keys per the
  driver's guidance.
- Masked staging can be smaller: a subset of tenants instead of a full copy.

## Sources
- [Regulation (EU) 2016/679 (GDPR)](https://eur-lex.europa.eu/eli/reg/2016/679/oj) · EUR-Lex · Art. 5(1)(e) storage limitation, Art. 12(3) one month, Art. 17 erasure and exceptions, Art. 25 by default, Art. 32 encryption and testing (read 2026-12-04)
- [EDPB CEF 2025 report on the right to erasure](https://www.edpb.europa.eu/system/files/2026-02/edpb_cef-report_2025_right-to-erasure_en.pdf) · EDPB · erasure in backups, verify and demonstrate erasure (read 2026-12-04)
- [EDPB press release on the erasure report](https://www.edpb.europa.eu/news/edpb-identifies-challenges-hindering-the-full-implementation-of-the-right-to-erasure_en) · EDPB · published 2026-02-18, backups among the challenges (read 2026-12-04)
- [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/) · MongoDB · 60 s task, restrictions, heavy initial delete (read 2026-12-04)
- [Redis EXPIRE](https://redis.io/docs/latest/commands/expire/) · Redis · TTL cleared by `SET`, expiry mechanics (read 2026-12-04)
- [PostgreSQL table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) · PostgreSQL · dropping partitions for retention (read 2026-12-04)
- [MongoDB Queryable Encryption](https://www.mongodb.com/docs/manual/core/queryable-encryption/) · MongoDB · encrypted queries, diagnostics redacted (read 2026-12-04)
- [MongoDB security checklist](https://www.mongodb.com/docs/manual/administration/security-checklist/) · MongoDB · TLS, encryption at rest, CSFLE/QE (read 2026-12-04)
- [OWASP Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html) · OWASP · where to encrypt, KEK/DEK, AES-GCM, store less (read 2026-12-04)
- [OWASP Database Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Database_Security_Cheat_Sheet.html) · OWASP · TLS, separate environments, protected backups (read 2026-12-04)
- [libpq SSL support](https://www.postgresql.org/docs/current/libpq-ssl.html) · PostgreSQL · `verify-full` recommended (read 2026-12-04)
- [MySQL 8.4 encrypted connections](https://dev.mysql.com/doc/refman/8.4/en/using-encrypted-connections.html) · Oracle · server and client settings (read 2026-12-04)
- [Encrypting Amazon RDS resources](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) · AWS · encryption at creation, KMS key loss (read 2026-12-04)
- [PostgreSQL Anonymizer](https://postgresql-anonymizer.readthedocs.io/en/stable/) · project docs · static and dynamic masking, anonymous dumps (read 2026-12-04)
- [Neon branching](https://neon.com/docs/introduction/branching) · Neon · copy-on-write branches, schema-only branching (read 2026-12-04)
