# 476-01: facts.d.mts and detect-files.mjs: facts from file names and manifests

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Facts shape (the contract for every step; declared in examples/devops-studio/scripts/facts.d.mts, written in step 01). `path` is repo-relative with `/`; `line` is 1-based. Loc = { path: string, line: number }.

```
Facts = { version: 2, generated: string, context: Context, repos: RepoFacts[], map: { links: { from, to, via, path, line }[], sharedSchemas: { repos: string[], paths: string[], identical: boolean }[] } }
Context = { stage: 'prototype'|'pre-production'|'production'|null, deploy: 'manual'|'pipeline'|null, artifact: 'commit'|'image'|'package'|null,
            plan: { protection: boolean|null, environments: boolean|null, codeScanning: boolean|null }, roles: Record<string, string[]> }
RepoFacts = {
  name, root, commit: string|null, roles: string[],            // guessed: service, mcp-server, iac, ops, static-site, library
  languages: Record<string, number>,
  manifests: { path, kind, dependencies: number, lockfile: string|null }[],
  dockerfiles: { path, from: { image, line, pinned: 'digest'|'tag'|'none' }[], user: string|null, userLine: number|null, stages: number }[],
  iac: { path, kind: 'terraform'|'helm'|'k8s'|'compose', lockfile: string|null, backend: { line, locking: boolean, encryption: boolean }|null }[],
  ci: { path, system: 'github'|'gitlab', triggers: string[], uses: { action, ref, pinned: boolean, line }[], permissions: 'top'|'jobs'|'partial'|'none',
        idToken: boolean, environments: { name, line }[], runs: { text, line }[], secrets: string[], services: { image, line }[] }[],
  supervisor: { kind: 'pm2'|'systemd', path, line, name: string|null, user: string|null, restartLimit: boolean, stopTimeout: string|null,
                logRotation: boolean, hardening: string[], homePaths: Loc[], nodeVersion: string|null }[],
  runtime: { nvmrc: string|null, engines: string|null, ciVersions: string[] },
  tests: { suites: { command: string, path: string }[], integration: { testcontainers: boolean, services: boolean, evidence: Loc[] } },
  openapi: string[], env_files: { path, ignored: boolean }[], update_bots: string[], load_tests: string[],
  migrations: { tool: string|null, folder: string|null, ignored: boolean, record: Loc|null },
  deploy: { runbooks: string[], scripts: string[], tags: boolean },
  mongo: { drivers: string[], uris: { path, line, credentials: boolean, tls: boolean, srv: boolean }[], indexes: Loc[], transactions: Loc[], writeConcern: Loc[], schemas: { path, sha256: string }[] },
  health: { path, line, route: string, failStatus: boolean|null, revision: boolean }[],
  config: { hardcoded: { path, line, kind: 'mongo-uri'|'host' }[], envReads: { name: string, path, line }[], bootCheck: Loc|null },
  logging: { libs: string[], requestId: Loc|null, redaction: Loc|null },
  security: { rateLimits: Loc[], credentialLookups: Loc[] },
  shutdown: Loc[],
  mcp: { defaultScopes: { path, line, write: boolean }|null, transportAuth: Loc|null, audit: Loc|null } | null,
  protection: null, scanners: {},
}
```

Read examples/devops-studio/checklist.md ("Context the checks read", "Facts each check reads"), examples/tower-optimizer/scripts/check-quotes.mjs (style).

1. Write examples/devops-studio/scripts/facts.d.mts with every interface above, exported.
2. detect-files.mjs exports pure functions on (relPaths: string[], read: (p) => string|null):
   - `manifests`: package.json (npm; dependencies = keys of dependencies + devDependencies), requirements.txt (pip; non-comment lines), pyproject.toml (poetry), go.mod, Cargo.toml, composer.json, Gemfile, pom.xml, build.gradle. Lockfile next to it: npm package-lock.json|yarn.lock|pnpm-lock.yaml|bun.lock|bun.lockb; pip only when every line pins `==` (then itself); poetry.lock; go.sum; Cargo.lock; composer.lock; Gemfile.lock; maven/gradle null.
   - `dockerfiles`: Dockerfile, Dockerfile.*, *.Dockerfile; FROM pins (digest @sha256, tag other than latest, else none), stage names not listed, last USER.
   - `iac`: *.tf folders as one entry per folder (lockfile = that folder's .terraform.lock.hcl if listed; backend = the `backend "..."` line, locking when `use_lockfile = true` or a dynamodb_table, encryption when an `encryption {` block or `encrypt = true` is in the folder), Chart.yaml helm, yaml with top-level apiVersion and kind k8s, docker-compose*.y*ml / compose.y*ml.
   - `envFiles(relPaths, gitignoreText)`: .env and .env.*; ignored by .gitignore patterns (plain names, `*` globs, trailing `/`); examples (.env.example, .env.sample, .env.template) ignored: true.
   - `updateBots`, `openapi` (yaml/json with a top-level openapi: or swagger: key), `loadTests` (files importing k6, *.jmx, locustfile.py).
   - `testSuites`: from package.json scripts whose name starts with test (command `npm run <name>`, path package.json), pytest.ini/pyproject [tool.pytest], *_test.go.
   - `migrationsInfo(relPaths, gitignoreText, read)`: tool migrate-mongo (migrate-mongo-config.js) or mongock (in a manifest); folder = a `migrations` dir; ignored true when .gitignore names a migrations folder or a migrate script; record = the first line containing `_migrations` or `changelog` collection names in a migrations folder, else null.
   - `loggingLibs` from manifests: pino, winston, bunyan, structlog, loguru, zap, zerolog, logback, log4j.
   - `guessRoles(facts-so-far)`: iac when only IaC files; static-site when an index.html at root or in public/ and no server framework; service when a manifest depends on express, fastify, koa, hapi, @nestjs/core, flask, fastapi, django, gin, echo or spring-boot; mcp-server when it depends on @modelcontextprotocol/sdk or mcp; library when a manifest has `main`/`exports` and no server framework; ops otherwise. Several roles allowed (mcp-server is also service).
Tests (tests/devops-studio-files.test.ts): package.json with express, mongoose, pino, jest and package-lock.json -> dependencies 4, lockfile set, role service; a package.json with no dependencies -> dependencies 0, lockfile null; requirements.txt unpinned -> lockfile null; Dockerfile `FROM node:22-alpine AS build` + `FROM node:22-alpine@sha256:` + 64 hex + `USER node`; a tf folder with main.tf containing `backend "s3" {` and `use_lockfile = true` and `encryption {` and a committed .terraform.lock.hcl -> lockfile and backend locking/encryption true; .env ignored by `.env` in .gitignore; a package.json depending on @modelcontextprotocol/sdk -> roles include mcp-server and service.

Files: examples/devops-studio/scripts/facts.d.mts, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/detect-files.d.mts, tests/devops-studio-files.test.ts
