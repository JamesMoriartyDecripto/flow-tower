# 480-24: inherited image users, env schemas, migrations at boot, database TLS values, engine-neutral data notes

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (new logic goes in its own detect-*.mjs file, not in inventory.mjs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the second evaluation round found these leads wrong when the experts read the code.
- DOP11: "container runs as root" on `FROM documenso/documenso`, an image that sets `USER nodejs`; a FROM line cannot show the user. A dev-only Dockerfile was judged, and the same manifest note was cited once per Dockerfile (12 times).
- DOP34:
  - pydantic `BaseSettings` fields and Joi/zod schemas over `process.env` were not env reads, so the check said "no env reads";
  - a lazy `requireEnv(` inside a function counted as a boot check.
- DOP19: a container that runs `prisma migrate deploy` (or `alembic upgrade`, `rails db:migrate`, `mix ecto.migrate`) at every start leaned pass.
- DOP21: an `sslmode` parameter counted as TLS whatever its value; `disable`, `allow` and `prefer` do not enforce it.
- DOP24: notes used MongoDB terms ("write concern") on PostgreSQL repos, and missed SQLAlchemy session commits and Spanner transactions.
- DOP12:
  - the cited line came from the finding's own commit, not the reviewed one;
  - per-environment dev and test env files, loaded on purpose, failed as "not git-ignored".
- DOP33:
  - a limiter mounted only when `NODE_ENV === 'production'` leaned pass;
  - Elixir `RateLimit.check_*` calls were missed.
- DOP38:
  - stopped at the first problem;
  - did not read Kubernetes `terminationGracePeriodSeconds`;
  - took `scripts/test-api.ts` as app code.
- DOP16 skipped compose files that commit a database password.
The scripts only READ the target repos; never store a secret value (record the variable name and line only).

Read examples/devops-studio/scripts/checks-rules.mjs, checks-rules-runtime.mjs, detect-code.mjs, detect-container.mjs, detect-files.mjs, ecosystems.mjs (isTestPath), scanners.mjs (gitleaks), and tests/devops-studio-runtime.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-ecosystems.test.ts.

1. DOP11:
   - When the last `FROM` is not an official base image, the user is unknown: open note "inherits USER from <image>: to verify", not a fail. Official bases are a name without `/`, or one starting with `library/`, `docker.io/library/`, `mcr.microsoft.com/`, `gcr.io/distroless/` or `cgr.dev/chainguard/`. A `FROM` of an earlier stage named in the same file follows that stage.
   - One shared `isDevDockerfile(path)` (name ends `.dev`, `.development`, `.local`, `.test`, or a folder named `dev`, `development` or `test`) is used by DOP11 and DOP38.
   - The manifests note is added once per repo.
2. DOP34 env reads:
   - the field names (upper-cased) of a Python class that subclasses `BaseSettings`;
   - the keys of an object schema (`Joi.object({ KEY: ...`, `z.object({ KEY: ...`) in a file that validates `process.env` with it.
   A `requireEnv(`/`required_env(` call counts as a boot check only at top level (no indentation).
3. DOP19: a migration command (`migrate deploy`, `migrate up`, `alembic upgrade`, `db:migrate`, `ecto.migrate`, `flyway migrate`, `knex migrate:latest`) in a Dockerfile `CMD`/`ENTRYPOINT` or in a script one of them runs (shellEntrypoints) makes the predicate fail: "migrations run at every start".
4. DOP21: in a connection string or settings, `sslmode=verify-full`, `verify-ca` or `require` count (`require` with the note "encrypts without verifying the server"); `disable`, `allow` and `prefer` are fail items naming the value. Prisma's `sslaccept=strict` counts as verifying.
5. DOP24 recognises SQL transactions (`session.commit()`, `with session.begin()`, `.transaction(`, `BEGIN`, Spanner `RunTransaction`/`runTransaction(`); notes name the engine family: "no transaction seen" (SQL) or "no write concern or transaction seen" (MongoDB).
6. DOP12:
   - A finding whose commit is not the reviewed one is cited `path:line@<short commit>`.
   - A committed env file named `.env.development`, `.env.dev`, `.env.test` or `.env.ci` (also under `config/`) with no gitleaks finding adds an open note "<path> committed: dev or test values only? to verify", not a fail.
7. DOP33:
   - A limiter mount whose line, or the line before it, tests `NODE_ENV`, `process.env.NODE_ENV`, `app.get('env')` or `Rails.env` leans fail with "mounted only in some environments".
   - `RateLimit.check`, `check_rate` and `rate_limit(` calls count as limiter calls.
8. DOP38:
   - Collect every problem, not the first.
   - Read `terminationGracePeriodSeconds` from Kubernetes YAML as the stop timeout.
   - ecosystems.mjs `isTestPath` is also true for a file whose name starts with `test-` or `test_` (any extension).
9. DOP16: a literal value for a variable named like `*PASSWORD*`, `*SECRET*` or `*_KEY` in a compose file's `environment:` adds a fail item with path and line, never the value; `${VAR}` references do not count.

Tests (append):
- runtime:
  - `FROM documenso/documenso:1.0` without USER gives the inherits note and no root fail;
  - `FROM node:22` without USER still fails;
  - `docker/development/Dockerfile.gotenberg` is skipped by both checks;
  - a start script `npx prisma migrate deploy && exec node server.js` fails DOP19;
  - k8s `terminationGracePeriodSeconds: 30` is a stop timeout.
- code:
  - `class Settings(BaseSettings):` with `secret_key: str` gives env read SECRET_KEY;
  - `Joi.object({ JWT_SECRET: Joi.string() })` validated against process.env gives JWT_SECRET;
  - an indented `requireEnv('X')` is no boot check;
  - `if (process.env.NODE_ENV === 'production') {` followed by `app.use('/v1/auth', authLimiter)` leans fail;
  - `RateLimit.check_burst_and_hourly(` is a limiter.
- checks:
  - `postgres://u@h/db?sslmode=prefer` fails DOP21 naming prefer;
  - `sslmode=verify-full` passes;
  - `session.commit()` in a .py file is a transaction;
  - a gitleaks finding from another commit is cited with `@`;
  - `config/.env.dev` committed gives the open note;
  - compose `POSTGRES_PASSWORD: postgres` gives a DOP16 item without the value;
  - `POSTGRES_PASSWORD: ${DB_PASSWORD}` does not.
- ecosystems: `isTestPath('scripts/test-api.ts')` is true.

Files: examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/detect-container.mjs, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/ecosystems.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-runtime.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-ecosystems.test.ts
