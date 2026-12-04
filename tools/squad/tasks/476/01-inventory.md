# 476-01: inventory.mjs reads repos into facts.json

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies (like examples/tower-optimizer/scripts): node:fs, node:path, node:child_process only. Each file under 400 lines; comments explain why. Verify: run test on tests/devops-studio-inventory.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read examples/devops-studio/checklist.md (section "Facts each check reads"), examples/tower-optimizer/scripts/check-quotes.mjs and check-quotes.d.mts (style: exported pure functions, CLI guarded by `import.meta.url === pathToFileURL(argv[1]).href`), tests/tower-optimizer.test.ts (test style).

Why (#476): the DevOps Studio's facts come from code, never from a model. The scripts only READ the target repos: never install, build or run anything from them (their scripts are untrusted).

CLI: `node examples/devops-studio/scripts/inventory.mjs <repo-dir>... [--out facts.json]` (stdout when no --out). Exit 1 with a message if a dir does not exist.

Data shape (write it as JSDoc typedefs in detect.mjs and as interfaces in inventory.d.mts). Every `path` is relative to the repo root with `/` separators; every `line` is 1-based.

```
Facts = { version: 1, generated: string /* ISO */, repos: RepoFacts[], map: { links: { from: string, to: string, via: string, path: string, line: number }[] } }
RepoFacts = {
  name: string,               // folder basename
  root: string,               // absolute path
  commit: string | null,      // `git rev-parse HEAD`, null when not a git repo
  languages: Record<string, number>,   // file extension (without dot) -> file count, only source extensions: js ts mjs cjs jsx tsx py go java kt rb php cs rs
  manifests: { path, kind: 'npm'|'pip'|'poetry'|'go'|'maven'|'gradle'|'cargo'|'composer'|'bundler', lockfile: string|null }[],
  dockerfiles: { path, from: { image: string, line: number, pinned: 'digest'|'tag'|'none' }[], user: string|null, userLine: number|null, stages: number }[],
  ci: { path, system: 'github'|'gitlab', triggers: string[], uses: { action: string, ref: string, pinned: boolean, line: number }[], permissions: 'top'|'jobs'|'partial'|'none', idToken: boolean, environments: { name: string, line: number }[], runs: { text: string, line: number }[], secrets: string[] }[],
  iac: { path, kind: 'terraform'|'helm'|'k8s'|'compose' }[],
  tests: { unit: { frameworks: string[], dirs: string[] }, integration: { testcontainers: boolean, mongoService: boolean, evidence: { path, line }[] } },
  openapi: string[],          // paths of openapi/swagger yaml or json files (top-level key `openapi:` or `swagger:`)
  env_files: { path, ignored: boolean }[],   // .env and .env.* files; `.env.example`, `.env.sample`, `.env.template` are listed with ignored: true
  update_bots: string[],      // .github/dependabot.yml|yaml, renovate.json, .renovaterc, .renovaterc.json, .github/renovate.json
  migrations: { tool: string, path: string }[],   // migrate-mongo (migrate-mongo-config.js), mongock (dependency), a `migrations/` dir ('folder')
  mongo: { drivers: string[], uris: { path, line, credentials: boolean, tls: boolean, srv: boolean }[], indexes: { path, line }[], transactions: { path, line }[], writeConcern: { path, line }[] },
  health: { path, line, route: string }[],
  logging: { lib: string, path: string }[],   // from manifests: pino, winston, bunyan, structlog, loguru, zap, zerolog, logback, log4j
  load_tests: string[],       // files importing k6, *.jmx, locustfile.py, gatling simulations
  config: { hardcoded: { path, line, kind: 'mongo-uri'|'host' }[] },
  protection: null,           // filled by a later step through gh; always null here
}
```

Rules for detection (keep each a small pure function in detect.mjs taking (path, text) and returning partial facts; inventory.mjs walks and merges):
1. Walk with readdirSync recursively; skip `.git`, `node_modules`, `vendor`, `dist`, `build`, `.venv`, `target`, and files over 1 MB. Never follow symlinks (lstat).
2. Lockfiles next to the manifest: npm -> package-lock.json|yarn.lock|pnpm-lock.yaml|bun.lockb|bun.lock; pip (requirements.txt) -> null unless it pins every line with `==` (then the manifest itself); poetry (pyproject.toml with [tool.poetry]) -> poetry.lock; go.mod -> go.sum; cargo -> Cargo.lock; composer -> composer.lock; bundler (Gemfile) -> Gemfile.lock; maven/gradle -> null.
3. Dockerfiles: `Dockerfile`, `Dockerfile.*`, `*.Dockerfile`. `FROM image[@sha256:...][ AS x]`: pinned 'digest' with @sha256, 'tag' with a tag other than `latest`, else 'none'; a FROM naming an earlier stage is not listed. `user`: the last USER value.
4. GitHub workflows `.github/workflows/*.yml|yaml`, line-based (no YAML parser): triggers from `on:` (scalar, list or map keys at the next indent); `uses: owner/repo@ref` lines (skip `./` local actions and `docker://`), pinned when ref is 40 hex chars; permissions 'top' if a top-level `permissions:` exists, 'jobs' if every job has one, 'partial' if some, 'none'; idToken when `id-token: write` appears; `environment:` values (scalar or `name:` under it); `run:` lines (single line, or the first line of a `|` block); secrets from `secrets.NAME`. GitLab `.gitlab-ci.yml`: system 'gitlab', triggers ['merge_request_event'] when that string appears, `script:` lines as runs, `environment:` names.
5. IaC: `*.tf` -> terraform; `Chart.yaml` -> helm; yaml with `apiVersion:` and `kind:` at top level -> k8s; `docker-compose*.yml|yaml`, `compose.yml|yaml` -> compose.
6. Tests: unit frameworks from manifests (jest, vitest, mocha, ava, pytest, go test when `_test.go` files exist, junit); dirs named test, tests, __tests__, spec. Integration: `testcontainers` or `@testcontainers/mongodb` in a manifest or import -> testcontainers; a CI workflow with a `services:` entry whose image starts with `mongo` -> mongoService.
7. Mongo: drivers from manifests (mongodb, mongoose, pymongo, motor, mongo-driver, spring-boot-starter-data-mongodb); uris: string literals matching `mongodb(\+srv)?://` in source and config (credentials when `user:pass@` with a non-placeholder password, i.e. not `${`, `<`, `$`, `***`); tls from `tls=true` / `ssl=true` in the URI or `tls: true` near it; indexes: `createIndex(`, `.index(`, `index: true`, `create_index(`; transactions: `startSession(` / `withTransaction(` / `start_transaction(`; writeConcern: `writeConcern` / `w: 'majority'` / `w=majority`.
8. Health: route strings `/health`, `/healthz`, `/ready`, `/readyz`, `/livez` in source files.
9. config.hardcoded: mongo URIs (kind 'mongo-uri') and `http(s)://` hosts that are not localhost, example.com, or in test/fixture paths, inside source files (kind 'host'). Skip test dirs.
10. Never store a secret value: a URI with credentials is recorded with credentials: true and no URI text.
11. map.links: for each repo, a string literal or env default containing another repo's name as a hostname (`http://<name>` or `<name>:port`) -> link from this repo to that one, via 'http'.

Tests (tests/devops-studio-inventory.test.ts, every `it` with { timeout: 20000 }): build two temp repos with writeFileSync (git init + one commit in the first only): repo A has package.json with express, mongoose, pino, jest and package-lock.json, a Dockerfile with `FROM node:22-alpine AS build`, `FROM node:22-alpine@sha256:<64 hex>` and `USER node`, a workflow with `on: [pull_request]`, `permissions: { contents: read }` at top, `uses: actions/checkout@v4` and a SHA-pinned action, `environment: production`, a mongo service container, src/db.js with `mongodb+srv://user:s3cret@cluster0.example.net/app` and `createIndex(`, src/app.js with `app.get('/healthz'` and `http://repo-b:8080/`, a `.env` file and a .gitignore listing it. Repo B (named repo-b) has requirements.txt without pins and a Dockerfile `FROM python:latest`. Assert: A's commit is a 40-char sha and B's is null; manifests and lockfiles; dockerfile pins and user; ci triggers, pinned flags, permissions 'top', environment production, mongoService true; mongo uri credentials true, srv true and that the JSON output contains no `s3cret`; health route; env file ignored true; B's dockerfile pinned 'none' and pip lockfile null; map.links has A -> repo-b. Plus one CLI test through execFileSync with --out.
Files: examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/detect.mjs, examples/devops-studio/scripts/inventory.d.mts, tests/devops-studio-inventory.test.ts
