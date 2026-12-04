# DATA-SCALING · The database is slow or full: what do we do first?

- **Area**: data
- **Owner**: data
- **Related checks**: DOP23, DOP32, DOP24
- **Last checked**: 2026-12-04

## Short answer
Measure before scaling: find the top queries by total time (`pg_stat_statements`, the MySQL slow log, the
MongoDB profiler or Atlas Query Profiler) and fix them with indexes and query changes. Then, in order: bound
and pool connections, scale the instance up, cache hot reads, add read replicas, partition big tables. Shard
last, only when one primary cannot take the writes or hold the data on the largest instance you can buy.
Most `small` and `medium` loads never need more than one well-indexed primary of the right size. What changes
the answer: serverless or many app instances (pooling becomes step 1), and a read-heavy load that tolerates
stale reads (replicas earlier).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Query and index work: slow-query log, `EXPLAIN`, indexes declared in migrations | always first; any tier | none | a developer who reads query plans | hours to days |
| 2 | Connection pooling: driver pool sized per instance; PgBouncer or a managed pooler (RDS Proxy, Supabase/Neon poolers) | many app instances, serverless functions, connection errors | pooler is often included; RDS Proxy billed separately (to verify) | a developer | hours |
| 3 | Vertical scaling: a bigger instance class, more RAM, faster storage (provisioned IOPS) | CPU, memory or I/O near saturation after step 1 | each class step roughly doubles the instance price (illustrative) | none | minutes, a restart or failover |
| 4 | Cache: Redis or Valkey for hot reads, sessions, rate limits; HTTP caching at the edge | the same reads repeat and may be seconds or minutes stale | managed Valkey from $15 (DigitalOcean, read 2026-12-04) | a developer who designs invalidation | days |
| 5 | Read replicas: route reporting and read-only endpoints to replicas | reads dominate, a replica's lag is acceptable for those reads | one instance per replica | someone who watches replication lag | days |
| 6 | Partitioning big tables (PostgreSQL declarative partitioning, MySQL partitioning, MongoDB time series collections) | a table larger than the server's RAM, time-based queries and retention | none | a developer comfortable with DDL and locks | days to weeks |
| 7 | Sharding: MongoDB sharded cluster, Citus for PostgreSQL, Vitess for MySQL, or app-level tenant sharding | write volume or data size beyond the largest single primary, or tenant isolation required | several replica sets or clusters + routers | database specialists; on-call for a distributed system | months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | indexes for the queries you have; no extra moving parts |
| Tier 1 · first customers | 1-3 | measure, index, pool, size up; a bigger instance is cheaper than an engineer-week |
| Tier 2 · growth | 1-5 as measured | replicas for read-only paths and reporting; a cache where the hit ratio pays |
| Tier 3 · enterprise or regulated | as tier 2; 6 for retention by partition | partitions make deletion by age cheap ([DATA-LIFECYCLE](DATA-LIFECYCLE.md)) |
| Serverless app (Lambda, Vercel, Cloud Run with many instances) | 2 first | each instance opens its own pool; total connections are instances x pool size |
| `load` large with multi-tenant data | 6, then 7 by tenant | only with measured limits of a single primary |
| No ops people | managed versions of each step (provider pooler, managed replicas, managed cache) | fewer systems to run |

## Move up when
- **Indexes (1)**: a query in the top 5 by total time does a sequential or collection scan
  (`Seq Scan` on a large table, `COLLSCAN`), or p95 latency of an endpoint is dominated by one query.
- **Pooling (2)**: "too many connections" or connection timeouts in logs; total client connections near
  `max_connections` (PostgreSQL default "typically 100"; MongoDB drivers default `maxPoolSize` 100 per
  client); app instance count times pool size above the database limit.
- **Vertical (3)**: CPU above 70% or memory pressure (cache hit ratio falling, swap) for most of the
  business day for two weeks, after step 1 (illustrative thresholds).
- **Cache (4)**: the same read query is in the top 5 and its result can be stale for the cache TTL; measured
  hit ratio expected above about 80% (illustrative).
- **Replicas (5)**: reads are most of the load and the primary is still saturated after step 3, or a
  reporting job slows the API.
- **Partitioning (6)**: a table's size exceeds the server's physical memory (the PostgreSQL docs' rule of
  thumb), or deleting old rows by age takes hours.
- **Sharding (7)**: write throughput or storage needs exceed the largest practical instance, or a
  contract requires tenant data in separate clusters or regions.

## Do not adopt when
- Read replicas to fix a slow query: the replica runs the same slow plan. Index it.
- Replicas for read-your-own-writes paths (a user saves then reloads): standby data is "eventually
  consistent" with the primary; route those reads to the primary.
- Raising `max_connections` far above a few hundred instead of pooling: PostgreSQL sizes shared memory and
  other resources from `max_connections`. Pool instead.
- A cache in front of data that must be exact (balances, stock, permissions) unless every write invalidates
  it; serve those from the primary.
- Sharding before the shard key is clear: MongoDB warns a sharded cluster needs "careful planning, execution,
  and maintenance", and queries without the shard key go to every shard. Changing a key is resharding, a
  heavy operation.
- A multi-region active-active database for a `small` load: conflict handling and cost for no measured gain.

## Minimum good setup
**Find the queries**
```sql
-- PostgreSQL: postgresql.conf needs shared_preload_libraries = 'pg_stat_statements' (restart), then:
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SELECT query, calls, total_exec_time, mean_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```
MySQL: `slow_query_log=ON`, `long_query_time=0.5`, then `pt-query-digest` or Performance Schema digests.
MongoDB: `db.setProfilingLevel(1, { slowms: 100 })` or the Atlas Query Profiler; `explain("executionStats")`.

**Indexes as code**: create them in migrations (DOP19), not by hand in a console; on PostgreSQL use `CREATE
INDEX CONCURRENTLY` on large live tables; verify that unique indexes exist in every environment (DOP23).

**Pools**
- One client and pool per process (MongoDB: "Use one `MongoClient` instance per application").
- Budget: `instances x pool size + admin headroom < max_connections`. Example (illustrative): 6 instances x
  10 = 60 against a limit of 100.
- PgBouncer: default `pool_mode` is `session`; `transaction` mode multiplexes better but breaks `SET`,
  `LISTEN`, session advisory locks and SQL `PREPARE`; protocol-level prepared statements work when
  `max_prepared_statements` is non-zero (default 200). Check the ORM before switching.
- RDS Proxy queues or rejects connections over its limits instead of overloading the database; it pins a
  session for statements over 16 KB and does not support `CancelRequest` on PostgreSQL.

**Cache (Redis/Valkey)**: set `maxmemory` (0, the default on 64-bit, means no limit) and a policy:
`allkeys-lru` is "a good default" for a pure cache; the default `noeviction` returns errors on writes when
full. Keep cache and durable data (queues, sessions that matter) in separate instances. Every key has a TTL
or is evicted; keep the source of truth in the database.

**Replicas**: route by intent (a read-only connection string for reporting); alert on replication lag; on
PostgreSQL, long queries on a standby can be cancelled by replay conflicts (`max_standby_streaming_delay`,
`hot_standby_feedback` trades this for bloat on the primary). An RDS Multi-AZ instance standby serves no
reads; a read replica or a Multi-AZ DB cluster does.

**Durable writes and transactions** (DOP24), per engine:
- **MongoDB**: keep write concern `w: "majority"` (the implicit default; it falls back to `w: 1` when a
  replica set has arbiters and too few data-bearing members, so avoid arbiters) on writes that move money or
  state; `w: 1` writes "can be rolled back" on failover. Use a multi-document transaction only when several
  documents must change together; one document is already atomic, and embedding often removes the need.
  Retryable writes are on by default in drivers for 4.2+ (replica set or sharded cluster, never a standalone).
- **PostgreSQL**: `synchronous_commit` stays `on` (the default; `off` can lose the last commits after a
  crash, without corruption); wrap multi-row changes in one transaction; retry serialization failures.
- **MySQL (InnoDB)**: `innodb_flush_log_at_trx_commit=1` and `sync_binlog=1` for full durability (both the
  defaults in 8.x: to verify on your server with `SELECT @@innodb_flush_log_at_trx_commit, @@sync_binlog;`).
- **Redis/Valkey** is not the store of record for money or state unless AOF is on ([DATA-BACKUPS](DATA-BACKUPS.md)).

**Load test** before and after a change, against a restored copy, with thresholds (DOP32, k6).

## Automate
- Slow-query capture always on in production (pg_stat_statements, slow log, profiler at a slow threshold).
- Alerts: CPU, memory, disk at 80%, connections at 80% of the limit, replication lag, cache evictions and
  hit ratio (`keyspace_hits / (keyspace_hits + keyspace_misses)`).
- A migration linter in CI for PostgreSQL (Squawk) to catch locking DDL such as non-concurrent index builds.
- Storage autoscaling on managed instances.
- Leave manual on purpose: instance class changes (a restart or failover), adding a replica to the read path,
  choosing a shard key.

## Where to look
- **In the repo**: pool settings in connection code (`max`, `pool_size`, `connectionLimit`, `maxPoolSize`,
  `connection_limit` in Prisma URLs, `pgbouncer=true`), `pgbouncer.ini`, ORM schemas with index declarations
  (`@@index`, `@@unique` in `schema.prisma`, `index: true` in Mongoose, `createIndex(` calls, `CREATE INDEX` in
  `migrations/`), read-replica URLs (`DATABASE_REPLICA_URL`, `readPreference=`), cache clients (`ioredis`,
  `redis`, `@upstash/redis`, `valkey`), `maxmemory` in `redis.conf`, k6/Locust/JMeter files, IaC
  `instance_class`, `aws_db_proxy`, `replicate_source_db`, `aws_elasticache_*`, partitions (`PARTITION BY`).
- **Outside the repo** (read-only): `SELECT count(*) FROM pg_stat_activity;`, `SHOW max_connections;`,
  `pg_stat_statements`, `pg_stat_replication` (lag), `pg_stat_database_conflicts` on a standby;
  `SHOW GLOBAL STATUS LIKE 'Threads_connected';` in MySQL; `db.serverStatus().connections` in mongosh;
  `INFO stats` and `INFO memory` in Redis; provider metrics (CloudWatch `DatabaseConnections`, `CPUUtilization`,
  `ReplicaLag`, `FreeableMemory`; Cloud SQL and Atlas dashboards).

## Operate it
- **Connection storm** after a deploy or failover: every instance reconnects at once; errors "too many
  connections". First response: lower pool sizes or instance count, put a pooler in front, add jitter to
  reconnects.
- **A new query without an index** after a release: CPU jumps, top query is new. Roll back or create the
  index concurrently; add the index to migrations.
- **Replica lag** grows: stale reads, cancelled standby queries. Move heavy reads off, check long transactions
  on the primary, scale the replica.
- **Cache stampede**: a hot key expires and all requests hit the database. Use jittered TTLs or a single
  refresher.
- **Cache full with `noeviction`**: writes to the cache fail. Set `maxmemory-policy allkeys-lru` for a cache.
- **Lock waits from DDL** on a big table: a migration blocks writes. Cancel it; rewrite with concurrent or
  batched operations.

## Cost levers
- Indexes and query fixes cost engineering hours, not monthly money: do them first.
- One size up is usually cheaper than a replica plus the routing code (illustrative); measure after.
- Replicas and caches each add an instance to pay, patch and watch; remove ones with low traffic.
- Committed-use or reserved pricing once the size is stable.
- Partition and drop old data instead of growing storage forever ([DATA-LIFECYCLE](DATA-LIFECYCLE.md)).

## Sources
- [pg_stat_statements](https://www.postgresql.org/docs/current/pgstatstatements.html) · PostgreSQL · setup, columns (read 2026-12-04)
- [Connections and authentication](https://www.postgresql.org/docs/current/runtime-config-connection.html) · PostgreSQL · `max_connections` default and resource sizing (read 2026-12-04)
- [Hot standby](https://www.postgresql.org/docs/current/hot-standby.html) · PostgreSQL · eventual consistency, query conflicts (read 2026-12-04)
- [Table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) · PostgreSQL · when partitioning pays, dropping partitions (read 2026-12-04)
- [PgBouncer features](https://www.pgbouncer.org/features.html) · PgBouncer · pool modes and what transaction mode breaks (read 2026-12-04)
- [PgBouncer configuration](https://www.pgbouncer.org/config.html) · PgBouncer · defaults (read 2026-12-04)
- [Amazon RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html) · AWS · pooling, queuing, limitations (read 2026-12-04)
- [Multi-AZ DB instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html) · AWS · standby serves no reads (read 2026-12-04)
- [MongoDB connection pool overview](https://www.mongodb.com/docs/manual/administration/connection-pool-overview/) · MongoDB · `maxPoolSize` 100, one client per app (read 2026-12-04)
- [MongoDB sharding](https://www.mongodb.com/docs/manual/sharding/) · MongoDB · vertical vs horizontal, considerations, scatter/gather (read 2026-12-04)
- [Write concern](https://www.mongodb.com/docs/manual/reference/write-concern/) · MongoDB · implicit default `majority`, arbiter exception, journaling (read 2026-12-04)
- [Transactions](https://www.mongodb.com/docs/manual/core/transactions/) · MongoDB · when to use multi-document transactions, rollback with `w: 1` (read 2026-12-04)
- [Retryable writes](https://www.mongodb.com/docs/manual/core/retryable-writes/) · MongoDB · on by default for 4.2+ drivers, not on standalone (read 2026-12-04)
- [Write ahead log settings](https://www.postgresql.org/docs/current/runtime-config-wal.html) · PostgreSQL · `synchronous_commit` default `on` (read 2026-12-04)
- [Asynchronous commit](https://www.postgresql.org/docs/current/wal-async-commit.html) · PostgreSQL · risk is loss of the last transactions, not corruption (read 2026-12-04)
- [Redis key eviction](https://redis.io/docs/latest/develop/reference/eviction/) · Redis · `maxmemory`, policies, hit ratio (read 2026-12-04)
- [DigitalOcean managed databases pricing](https://www.digitalocean.com/pricing/managed-databases) · DigitalOcean · managed Valkey entry price (read 2026-12-04)
