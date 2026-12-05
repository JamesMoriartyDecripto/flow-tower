# CD-DBMIGRATIONS · How do schema and data changes ship without breaking the running app?

- **Area**: delivery
- **Owner**: release
- **Related checks**: DOP08, DOP19, DOP22, DOP23, DOP40
- **Last checked**: 2026-12-04

## Short answer
Every schema and data change is a versioned script in the repo, applied by a migration tool that records
what ran in each environment, tested in CI against the same database engine and major version as
production, and run as its own step before (or after) the code deploy, never silently at app boot on many
replicas. Every change is backward compatible with the code currently running: breaking changes go through
expand and contract over two or more deploys. "Rollback" means rolling the code back over a compatible
schema, or a forward fix; a restore from backup is for lost or corrupted data only. What changes the answer:
`availability` (99.9%+ forbids long locks during traffic), table size (millions of rows need online
techniques), and the engine (document databases change shape in code, not in DDL).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Idempotent scripts in a folder plus an applied-changes record (a `migrations` table or collection), dry-run by default, run by hand from the runbook | tier 0-1, one database, few changes | 0 | one developer who knows the database | hours |
| 2 | A migration tool of the stack, run as a deploy step: Prisma Migrate, Django, Rails, Alembic, Flyway, Liquibase, golang-migrate, Sqitch, Atlas; migrate-mongo or the schema-versioning pattern for MongoDB | any service with real data | 0 for open-source editions; Flyway undo needs Teams, Atlas lint needs Pro (prices to verify) | the same | a day |
| 3 | Step 2 + CI: migrations applied to a fresh database in a service container, then the integration tests; a linter for risky DDL (Squawk for PostgreSQL, Atlas lint, Flyway check); a drift check against production's schema | real customers, more than one developer writing migrations | 0 on hosted CI | the same | a day |
| 4 | Step 3 + expand and contract as the rule, lock and statement timeouts on every migration, batched backfills as separate jobs | `availability` 99.9%+, tables over about a million rows or busy (illustrative) | 0 | someone who reads query plans and lock levels | days |
| 5 | Online schema change tools: pgroll (PostgreSQL, versioned views), pg-osc, gh-ost (MySQL, binlog based), managed equivalents | very large or hot tables where even an index or column change locks too long | the tool and a copy of the table during the change | a database specialist | weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 or 2 | Record what ran; recreate freely while no real data exists |
| Tier 1 · first customers | 2 + CI from step 3 | A failed migration is the most common reason a deploy cannot be rolled back |
| Tier 2 · growth | 3 + 4 | Deploys during traffic; several developers change the schema |
| Tier 3 · enterprise or regulated | 4, with the migration reviewed by a second person and its output kept per environment | Change records and separation of duties cover data changes too (EU DORA Art. 9, which binds the financial entity and reaches its ICT providers through Art. 30 contract terms) |
| Sensitive or personal data | at least 3; backfills tested on synthetic data, never on a production copy outside production | Data changes are where personal data leaks into logs and dumps |
| Several repos share one database | 3 with one schema source and a drift check (DOP40) | Two migration histories on one database diverge silently |

## Move up when
- **A migration ran twice, or nobody knows if it ran in staging** → step 2: a tool that records history.
- **A migration failed in production that passed locally** (different engine version, real data) → step 3.
- **A deploy caused errors because old instances met the new schema**, or a lock queued requests for more
  than a few seconds → step 4.
- **A table is large enough that `ALTER` or index builds take minutes on a staging copy** → measure on a
  production-sized copy, then step 4 techniques, then step 5.

## Do not adopt when
- **Migrations run at app start or inside the deploy command**: every rollback and every new instance runs
  them again, and a rollback to an older image runs that image's migrations against the newer schema. Run
  them as one step before the deploy (a release phase, a one-off task or job), with their own credentials.
- **Down migrations as the rollback plan**: they rarely get tested and cannot bring back dropped data. Keep
  changes compatible so the code can roll back alone; restore only for data loss (and know the restore
  time from a test, DOP22). Prisma's own guidance: "a rollback is one more planned migration".
- **Migrations at app startup on several replicas**: concurrent runners and a boot loop if one fails. Run
  them once, as a deploy step or a single job, with the tool's lock.
- **An online schema tool for small tables**: PostgreSQL adds a column with a constant default without
  rewriting the table; a plain migration with a `lock_timeout` is enough.
- **SQLite or an in-memory fake in CI for a PostgreSQL or MongoDB production**: different types, locks and
  errors. Use a service container or Testcontainers with the production major version.
- **A paid migration product for a team with one database and a framework that already migrates**: use the
  framework's tool and add a free linter.

## Minimum good setup
Expand and contract (parallel change), for a rename or type change:
1. **Expand**: add the new column or table, nullable or with a constant default; deploy code that writes both
   and reads the old. Old and new code both work.
2. **Migrate**: backfill in batches (a job, not the migration transaction); switch reads to the new; verify.
3. **Contract**: a later deploy removes the old column once no running code uses it. Do not skip this step,
   or you end up worse off than before.

PostgreSQL rules that prevent most outages (ALTER TABLE takes `ACCESS EXCLUSIVE` unless documented otherwise):

```sql
SET lock_timeout = '3s';          -- fail fast instead of queueing every query behind the migration
SET statement_timeout = '15min';  -- illustrative; per migration, not in postgresql.conf
ALTER TABLE orders ADD COLUMN status text DEFAULT 'new';        -- non-volatile default: no rewrite
CREATE INDEX CONCURRENTLY idx_orders_status ON orders (status); -- outside a transaction; check for INVALID after a failure
ALTER TABLE orders ADD CONSTRAINT orders_status_nn CHECK (status IS NOT NULL) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_status_nn;        -- SHARE UPDATE EXCLUSIVE only
ALTER TABLE orders ALTER COLUMN status SET NOT NULL;            -- scan skipped thanks to the valid CHECK
```

Retry a migration that hit `lock_timeout`; never raise it to "make it pass".

MongoDB: no DDL, so the shape lives in code. Use the schema-versioning pattern
(a `schemaVersion` field; the code reads every live version), backfill in batches with a background job,
declare indexes in a versioned migration (migrate-mongo or the app's own), and build them before the code
that needs them ships (DOP23).

CI (step 3), after the service container from [CD-PIPELINE](CD-PIPELINE.md):

```yaml
      - run: npm run migrate:up          # fresh database, every migration from zero
      - run: npm run test:integration
      - run: npm run migrate:status      # fails if a migration file is missing from history
      # PostgreSQL: npx squawk migrations/*.sql (flags locking and breaking DDL)
```

Deploy order ([CD-RELEASE](CD-RELEASE.md) runbook): back up or confirm the latest backup, run migrations (expand only),
deploy code, watch, later deploy the contract. Each migration file states its rollback: "compatible: roll
the code back" or "needs restore: <why>".

Dangerous defaults: ORMs that sync the schema automatically (`synchronize: true`, `db push`) in production;
a migration and a long backfill in one transaction; dropping a column in the same deploy that stops using it.

## Automate
- Step 2: the tool runs in the deploy step with its lock; output kept in the deploy log per environment.
- Step 3: fresh-database migration plus tests on every PR; lint risky DDL; drift check (tool's `status` or
  diff against production schema, read-only) nightly.
- Step 4: backfills as resumable jobs with a batch size and a pause between batches.
- Leave manual on purpose: contract migrations (a person confirms nothing uses the old shape), restores, any
  migration on a table above the size threshold you measured.

## Where to look
- **In the repo**: `migrations/**`, `db/migrate/**` (Rails), `prisma/migrations/**` and `schema.prisma`,
  `alembic.ini` and `alembic/versions/**`, `*/migrations/*.py` (Django), `src/main/resources/db/migration/V*__*.sql`
  and `flyway.conf`/`flyway.toml`, `changelog*.xml|yaml` (Liquibase), `atlas.hcl`, `sqitch.plan`,
  `migrate-mongo-config.js`, `knexfile.*`, `drizzle.config.*`, `ormconfig*` (`synchronize`), scripts named
  `*backfill*`, `*migrate*`; `.gitignore` entries that hide them (DOP19 fails); `services:` with a database in CI.
- **Outside the repo** (read-only): the tool's status command against each environment (`prisma migrate
  status`, `flyway info`, `alembic current`, `migrate-mongo status`); in PostgreSQL `SELECT * FROM
  pg_stat_activity WHERE wait_event_type = 'Lock'`, invalid indexes (`SELECT indexrelid::regclass FROM
  pg_index WHERE NOT indisvalid`); in MongoDB `db.collection.getIndexes()` per environment.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Migration waits on a lock | Requests time out, `pg_stat_activity` shows a queue behind an `ALTER` | `lock_timeout` aborts it; retry off-peak; find the long transaction holding the lock |
| Migration failed halfway | Tool reports a dirty or failed version | Read the tool's repair procedure; fix forward; do not edit an applied file |
| Invalid index after `CONCURRENTLY` | `\d` shows INVALID | `DROP INDEX CONCURRENTLY` and rebuild, or `REINDEX INDEX CONCURRENTLY` |
| Old code meets new schema | Errors right after the migration, before the code deploy | The change was not backward compatible: roll forward the code, then fix the process (expand first) |
| Data loss or corruption | Wrong or missing rows | Stop writes to the affected part, restore to a point in time into a separate database, copy back what was lost |

## Cost levers
- Most of the cost is incident time: compatibility rules and lock timeouts are free.
- Paid tiers buy undo scripts, drift checks and lint (Flyway Teams/Enterprise, Atlas Pro); free linters
  (Squawk) and the framework's status command cover most tier 1-2 needs.
- Online schema tools double the table during the change: plan disk and replication capacity.

## Sources
- [DORA, Reg. (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EUR-Lex · Art. 9 binds financial entities; Art. 28(1)(a) and Art. 30(2) carry the duties to ICT providers by contract; read on an unofficial reproduction (digital-operational-resilience-act.com) because EUR-Lex refused automated access (read 2026-12-05)
- [Database change management](https://dora.dev/capabilities/database-change-management/) · DORA · versioned scripts, automation, expand and contract (read 2026-12-04)
- [ParallelChange](https://martinfowler.com/bliki/ParallelChange.html) · Danilo Sato on martinfowler.com · expand, migrate, contract (read 2026-12-04)
- [BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html) · Martin Fowler · separate schema changes from code deploys (read 2026-12-04)
- [ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html) · PostgreSQL 19 docs · lock levels, defaults without rewrite, NOT VALID and VALIDATE (read 2026-12-04)
- [CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html) · PostgreSQL · CONCURRENTLY and its caveats (read 2026-12-04)
- [Client connection defaults](https://www.postgresql.org/docs/current/runtime-config-client.html) · PostgreSQL · `lock_timeout`, `statement_timeout` (read 2026-12-04)
- [Schema versioning pattern](https://www.mongodb.com/docs/manual/data-modeling/design-patterns/data-versioning/schema-versioning/) · MongoDB (read 2026-12-04)
- [Data migration guide](https://www.prisma.io/docs/guides/database/data-migration) · Prisma · expand and contract with a backfill, rollback as a forward migration (read 2026-12-04)
- [Flyway commands](https://documentation.red-gate.com/fd/reference/commands) · Redgate · Undo is Teams, drift check Enterprise, check code Community (read 2026-12-04)
- [Migration linting](https://atlasgo.io/versioned/lint) · Atlas · destructive, breaking and locking checks; Pro only since v0.38 (read 2026-12-04)
- [pgroll](https://github.com/xataio/pgroll) · Xata · versioned views for zero-downtime PostgreSQL changes (read 2026-12-04)
- [gh-ost](https://github.com/github/gh-ost) · GitHub · triggerless online schema change for MySQL (read 2026-12-04)
- [PostgreSQL service containers](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers) · GitHub (read 2026-12-04)
- [Testcontainers](https://testcontainers.com/) · Testcontainers · real databases in tests (read 2026-12-04)
- [Squawk](https://github.com/sbdchd/squawk) · open source · linter for PostgreSQL migrations (read 2026-12-04)
