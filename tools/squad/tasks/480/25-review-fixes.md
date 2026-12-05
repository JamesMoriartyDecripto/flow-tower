# 480-25: review fixes for steps 21-24, and the rescan of six repos

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (new logic goes in its own detect-*.mjs file, not in inventory.mjs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): a fresh reviewer read steps 21-24 and confirmed each item below with a run; a rescan of six public repos found the rest. Several fixes of steps 22-24 went too wide (any `/mcp` prefix, any route path, any `NODE_ENV` test) or too narrow (test commands, runner labels). The scripts only READ the target repos.

Read the files listed below and their tests.

1. checks.mjs applicability: a check applies to a repo when its roles or its `guessedRoles` include `mcp-server` for checks whose appliesTo is `mcp-server` (DOP41); other roles still come from `roles` only.
2. MCP route detection (detect-files.mjs guessRoles):
   - a server route only: Phoenix/Rails verbs without parentheses (`post "/mcp", X, :y`, `forward "/mcp"`, `scope "/mcp"`), `app|router|server.(get|post|all|use)(`, Python decorators `@app.(get|post|route)(`, or a `mcp/route.(ts|js)` file route;
   - the path is exactly `/mcp` or `/mcp/...` (`\/mcp(?![\w-])`);
   - client calls (`api.`, `axios.`, `fetch(`, `http.`, `client.`, `request(`) never count.
3. Health routes (detect-code.mjs): a route is a health route when one of its path segments is exactly `health`, `healthz`, `healthcheck`, `health-check`, `readyz`, `livez`, `ready`, `heartbeat`; `status`, `up` and `ping` count only as the whole path or as `/api/<name>`. `/orders/:id/status` is not a health route.
4. CI test kinds (detect-ci.mjs RUN_KINDS):
   - `test` also for `make test`, `make check`, `tox`, `nox`, `just test`, `rake test`, `rake spec`, `bundle exec rspec`, `mvn verify`;
   - a service started on the same line before the test command (`docker compose up -d db && npm test`) counts;
   - repo scripts are followed relative to the step's `working-directory` (and the job's `defaults.run.working-directory`): `run: uv run bash scripts/tests-start.sh` with `working-directory: backend` reads `backend/scripts/tests-start.sh`.
5. `runs-on` is found at any job indentation; a job whose label is unknown (null) is not hosted for DOP01/DOP07, and the note says "runner label not found".
6. DOP16 compose secrets (detect-files.mjs):
   - skip compose files under test paths (`isTestPath`, so `docker-compose.test.yml`) or in a folder named `dev`, `development` or `local`;
   - a name counts when it contains `PASSWORD`, `SECRET` or `TOKEN`, or ends in `_KEY`, but not when it contains `ALLOW_EMPTY`;
   - values `$VAR`, `${VAR}`, empty, `yes`, `no`, `true` and `false` never count.
7. DOP20:
   - compose files are not infrastructure code: a repo whose `iac` holds only compose entries has none;
   - "no infrastructure code" (open, tier 2+) applies only to repos with role `service` or `infra`;
   - when another repo of the project has Terraform, Pulumi, CDK or CloudFormation, it is `n/a` "infrastructure code lives in <repo>".
8. DOP33 environment gate: lean fail "mounted only in some environments" only when the condition enables the limiter for production only (`=== 'production'`, `== "production"`, `=== 'prod'`, `Rails.env.production?`). A condition that turns it off in tests (`!== 'test'`, `skip: () => ... === 'test'`) adds no note. `app.use(limiter)` with a lowercase or any `*limiter`/`*Limiter` identifier is a mount.
9. DOP11:
   - passes only when it judged at least one Dockerfile that is not a dev one, or one supervisor entry; otherwise `n/a` "only dev images";
   - DOP19's migrations-at-start check also skips dev Dockerfiles (`isDevDockerfile`), and its MIGRATE pattern adds `manage.py migrate`.
10. DOP14: a CI step that pushes an image tagged with the commit or the release tag (`github.sha`, `GITHUB_SHA`, `github.ref_name`, `CI_COMMIT_SHA`, `CI_COMMIT_TAG` in `tags:` of docker/build-push-action, or in a `docker tag`/`docker push` run) sets `deploy.tags`.
11. Boot checks and env reads (detect-code.mjs):
    - a `requireEnv(`-style call counts when it is not inside a function body: top level, or inside a top-level object or array literal (track `function`, `=>` and `def` blocks);
    - schema keys come only from the schema object passed to the call that validates `process.env` (the identifier in `<id>.validate(process.env)`/`<id>.parse(process.env)`, or an inline object), top-level keys only;
    - `FastAPI(` with `openapi_url=None` anywhere inside the call's parentheses, across lines, is no generated spec;
    - `.txt` files are not scanned as source.
12. check-grounded.mjs:
    - a `(new)` or `(changed)` draft must be a file, not a directory;
    - without `--drafts`, a `(new)` or `(changed)` citation is checked as today but does not make a finding cited on its own: the finding needs one citation that resolves to an existing file at the commit.

Tests (append):
- checks: DOP41 applies (not n/a) for roles `service` with guessedRoles `mcp-server`; DOP20 for a `frontend` repo without IaC in a project whose `infra` repo has Terraform is n/a; a compose-only service repo at tier 2 is open; DOP11 on a repo whose only Dockerfile is `docker/dev/Dockerfile` is n/a.
- inventory: `src/settings.ts` with `api.get('/mcp-servers')` does not guess `mcp-server`; `router.ex` with `post "/mcp", MCP.MCPController, :handle` does.
- code:
  - `router.get('/orders/:id/status'` is no health route, `router.get('/api/health'` is;
  - `if (process.env.NODE_ENV !== 'test') app.use(apiLimiter)` has no gate note, `if (process.env.NODE_ENV === 'production') app.use(limiter)` has it;
  - `const config = {\n  db: requireEnv('DB'),\n}` is a boot check;
  - `function f() {\n  requireEnv('X')\n}` is not;
  - `app = FastAPI(\n  title="x",\n  openapi_url=None,\n)` gives no generated spec.
- ci:
  - a job with `services: { db: { image: postgres:16 } }` and `run: make test` keeps the service;
  - `run: docker compose up -d db && npm test` gives a service;
  - a step `run: bash scripts/t.sh` with `working-directory: backend` where `backend/scripts/t.sh` runs `pytest` is kind test;
  - `runs-on: self-hosted` under 4-space indentation is found and not hosted;
  - build-push-action with `tags: ghcr.io/x/y:${{ github.sha }}` sets deploy tags.
- runtime: `MYSQL_ALLOW_EMPTY_PASSWORD: "yes"` and `POSTGRES_PASSWORD: $DB_PASSWORD` give no DOP16 item, `SECRET_KEY_BASE: abcdef` gives one; `docker-compose.test.yml` is skipped; `python manage.py migrate && exec gunicorn` in a start script fails DOP19.
- grounded: `api/src/ (new)` with a drafts dir holding that folder is missing "no draft"; without drafts, a finding cited only by `api/x.ts (new)` is uncited.

Files: examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/detect-container.mjs, examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-checks.test.ts, tests/devops-studio-inventory.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-ci.test.ts, tests/devops-studio-runtime.test.ts, tests/devops-studio-grounded.test.ts
