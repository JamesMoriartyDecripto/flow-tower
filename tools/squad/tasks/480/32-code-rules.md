# 480-32: method definitions, guarded CI, compose test suites, Elixir env reads, connectors

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): evaluation runs on public repos found these results wrong on reading the code:
- `async rateLimit(key, limit) {` in a TypeScript class (a method nothing calls) counted as a mounted rate limiter for DOP33;
- a workflow on a non-hosted runner that is also guarded by `if: github.repository == 'owner/repo'` is only `open` ("a runner the repo must provide"): the guard means CI never runs in the team's copy, and the note is lost;
- `testcontainers` is always false and a compose test stack (`docker-compose.test.yml` with a database, run by the test job) is not seen, so DOP08 says "no integration setup seen";
- an Elixir app reads its configuration with `System.get_env("NAME")` and `System.fetch_env!("NAME")` in `config/runtime.exs`; none is an env read, so DOP34 was blind;
- `sslmode=disable` on a connection that goes through the Cloud SQL or AlloyDB connector (which encrypts and authorizes itself) fails DOP21;
- DOP41 writes "default scopes are not read-only" and "tool calls are not audited" when the detector found nothing either way.
The scripts only READ the target repos.

Read examples/devops-studio/scripts/detect-code.mjs (RATE_CALL, RATE_DECLARATION, ENV_READ, SSL_MODE and where uris are built), checks-rules.mjs (decideRun and gatedOf, DOP08, DOP21, DOP41), inventory.mjs (tests.integration), detect-files.mjs (compose entries in iac), and tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-inventory.test.ts.

1. detect-code.mjs: a method definition is not a rate-limit call: a line whose limiter name is followed by `(...)` and then `{` on the same line, with an optional `async`, `public`, `private`, `protected` or `static` before it and no `=`/`.`/`await` before the name (`async rateLimit(key, limit) {`, `rateLimit(req) {`).
2. checks-rules.mjs decideRun: when the only candidate runs are on a non-hosted runner and the workflow is also guarded to another repository (gatedOf gives a note), the result is `fail` with both notes; a guard alone keeps today's `open`.
3. inventory.mjs integration: `services` is also true when a compose file whose path is a test path or whose name contains `test` (`docker-compose.test.yml`) defines a database service (postgres, mysql, mariadb, mongo, redis image), with that compose path in `evidence`.
4. detect-code.mjs ENV_READ: also `System.get_env("NAME")`, `System.get_env("NAME", default)` and `System.fetch_env!("NAME")` (Elixir).
5. detect-code.mjs: a URI with `sslmode=disable` in a file that imports or calls a Cloud SQL or AlloyDB connector (`cloudsqlconn`, `alloydbconn`, `cloud-sql-python-connector`, `google.cloud.sql.connector`, `@google-cloud/cloud-sql-connector`, `@google-cloud/alloydb-connector`) is recorded with `connector: true` (declared in facts.d.mts). DOP21 does not fail on it; it adds a note "sslmode=disable behind a Cloud SQL or AlloyDB connector, which encrypts: to verify".
6. checks-rules.mjs DOP41: when `defaultScopes` is null the note is "default scopes not found: to verify"; when `audit` is null, "tool-call audit not found: to verify"; the result is `open`, not `fail`, unless a real failure (write scopes by default, no transport auth) is present.

Tests (append):
- code: `  async rateLimit(key: string, limit: number) {` inside a class gives no rate limit; `app.use(rateLimit({ windowMs: 1 }))` still gives one.
- checks: DOP01 with one pull_request test run on `runs-on: blacksmith-4vcpu` in a workflow gated to another repository is `fail` with two notes.
- inventory: a repo with `docker-compose.test.yml` holding `image: postgres:16` has `tests.integration.services` true.
- code: `config :app, secret: System.fetch_env!("SECRET_KEY_BASE")` gives the env read `SECRET_KEY_BASE`; `System.get_env("PORT", "4000")` gives `PORT`.
- code and checks: a Go file importing `cloud.google.com/go/alloydbconn` with `sslmode=disable` in its DSN gives a uri with `connector: true`, and DOP21 is not `fail`.
- checks: DOP41 with `defaultScopes: null`, transport auth present and `audit: null` is `open` with both "not found" notes.

Files: examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-inventory.test.ts
