# 480-28: dependencies with extras, web servers, env gates and test suites seen

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the third evaluation round on seven repos found facts the scripts miss, each one turning a check wrong:
- `dependencies = ["fastapi[standard]<1.0.0,>=0.114.2", ...]` in a pyproject: the PEP 621 regex stops at the first `]`, inside the extras, and counts 0 dependencies, so DOP02 would pass a pyproject with no lockfile;
- a web app on Hono, React Router or Next.js was guessed `library` (its package.json has `main` or `exports`), because those servers are not in the list that makes a repo a `service`;
- `config.env === 'production'` gating a rate limiter is not seen as a gate (only `NODE_ENV` is), so DOP33 reported the limiter as mounted everywhere;
- a Joi schema validated through a chain, `envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env)`, gives no env reads;
- a top-level arrow function that calls `requireEnv(` (`export const getKey = () => requireEnv('KEY')`) runs lazily, yet counts as a boot check for DOP34;
- logrus, python-json-logger, serilog and monolog are not logging libraries for DOP29;
- a repo with pytest tests but no `pytest.ini` or `[tool.pytest` section has no pytest suite;
- the SEC-API `mcp-server` platform signal fires on `e2e/package.json`, a test dependency.
The scripts only READ the target repos.

Read examples/devops-studio/scripts/detect-files.mjs (manifest dependency count, SERVERS and guessRoles, loggingLibs, testSuites), detect-code.mjs (ENV_GATE, schemaEnvReads, the boot check line), detect-platform.mjs, ecosystems.mjs (isTestPath), and tests/devops-studio-files.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-platform.test.ts.

1. pyproject PEP 621 `dependencies`: count the quoted strings up to the closing `]` that is outside a quoted string, so extras such as `"fastapi[standard]"` and `"uvicorn[standard]>=0.30"` do not end the list.
2. SERVERS: add `hono`, `@hono/node-server`, `next`, `@react-router/serve`, `@remix-run/serve`, `@remix-run/express`, `nuxt`, `@sveltejs/kit`, `starlette`, `rails`, `phoenix`, `laravel/framework`. A repo with one of them is `service`, never `library`, as today for express.
3. ENV_GATE: a comparison of `<name>.env`, `<name>.environment`, `<name>.ENVIRONMENT` or `<name>.NODE_ENV` (any object name: `config.env`, `settings.ENVIRONMENT`) with `'production'` or `'prod'` is a gate too.
4. schemaEnvReads: the schema name is found when calls are chained between it and the validate call: `<name>.prefs(...).validate(process.env)`, `<name>.strict().parse(process.env)`.
5. Boot check: a top-level line that calls `requireEnv(` or `required_env(` inside an arrow function or a function declaration on that same line (`=>` or `function` before the call) is not a boot check; a plain top-level call (`const KEY = requireEnv('KEY')`) still is.
6. loggingLibs: add `python-json-logger`, `serilog`, `monolog`. Go modules are named by path, which hasDep never matches (it refuses a name after `/`), so zap and zerolog are missed today too: match the module paths `go.uber.org/zap`, `github.com/rs/zerolog` and `github.com/sirupsen/logrus` in go.mod and report them as `zap`, `zerolog`, `logrus`.
7. testSuites: a pytest suite (`{ command: 'pytest', path }`) also when a `conftest.py` exists (path: the first conftest.py), or a `requirements*.txt` or pyproject lists `pytest`; at most one pytest suite per repo.
8. detect-platform: a text signal never fires on a file under a test path (ecosystems.mjs `isTestPath`); path-only signals are unchanged.

Tests (append):
- files: a pyproject with `dependencies = [\n "fastapi[standard]<1.0.0,>=0.114.2",\n "uvicorn[standard]",\n "pydantic"\n]` counts 3.
- files: package.json with `hono` in dependencies and `"exports": "./dist/index.js"` guesses `service` and not `library`.
- files: loggingLibs finds `logrus` and `zap` in a go.mod require block (`github.com/sirupsen/logrus v1.9.3`, `go.uber.org/zap v1.27.0`).
- files: a repo with `backend/tests/conftest.py` and a pyproject without a pytest section has one suite with command `pytest`.
- code: `if (config.env === 'production') app.use('/v1/auth', authLimiter);` gives a gated rate limit.
- code: `const { value: envVars } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);` with `const envVarsSchema = Joi.object().keys({ JWT_SECRET: Joi.string() })` gives an env read `JWT_SECRET`.
- code: `export const getKey = () => requireEnv('KEY');` at top level is no boot check; `const KEY = requireEnv('KEY');` is one.
- platform: `e2e/package.json` holding `"@modelcontextprotocol/sdk": "1.0.0"` gives no `mcp-server` hit; `package.json` holding it does.

Files: examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/detect-platform.mjs, tests/devops-studio-files.test.ts, tests/devops-studio-code.test.ts, tests/devops-studio-platform.test.ts
