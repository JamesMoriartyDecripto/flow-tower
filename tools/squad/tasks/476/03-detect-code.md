# 476-03: detect-code.mjs: facts from source files

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies: node:fs, node:path, node:child_process only. Comments explain why.
Size: each file you write stays under 150 lines. Write a file with write_file in parts of at most 80 lines: the first part with write_file, each next part appended with edit_file (old = the file's last line). A longer single call gets cut and is lost.
Verify: run test on tests/devops-studio-inventory.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio's facts come from code, never from a model. The scripts only READ the target repos: never install, build or run anything from them.

Read examples/devops-studio/scripts/inventory.d.mts (fields mongo, health, config), examples/devops-studio/scripts/detect-files.mjs (style).

Export `scanSource(relPath, text, { isTest })` returning { uris, indexes, transactions, writeConcern, health, hardcoded, hosts } for one file, following rules 7 (uris, indexes, transactions, writeConcern), 8, 9, 10:
7. Mongo: drivers from manifests (mongodb, mongoose, pymongo, motor, mongo-driver, spring-boot-starter-data-mongodb); uris: string literals matching `mongodb(\+srv)?://` in source and config (credentials when `user:pass@` with a non-placeholder password, i.e. not `${`, `<`, `$`, `***`); tls from `tls=true` / `ssl=true` in the URI or `tls: true` near it; indexes: `createIndex(`, `.index(`, `index: true`, `create_index(`; transactions: `startSession(` / `withTransaction(` / `start_transaction(`; writeConcern: `writeConcern` / `w: 'majority'` / `w=majority`.
8. Health: route strings `/health`, `/healthz`, `/ready`, `/readyz`, `/livez` in source files.
9. config.hardcoded: mongo URIs (kind 'mongo-uri') and `http(s)://` hosts that are not localhost, example.com, or in test/fixture paths, inside source files (kind 'host'). Skip test dirs.
10. Never store a secret value: a URI with credentials is recorded with credentials: true and no URI text.

`hosts` lists the hostnames of `http(s)://name[:port]` literals (used later for the system map). Never return a URI's text when it has credentials: only path, line and the booleans.
Append to tests/devops-studio-inventory.test.ts (each `it` with { timeout: 20000 }): `mongodb+srv://user:s3cret@cluster0.example.net/app` -> credentials true, srv true, and JSON.stringify of the result does not contain `s3cret`; `mongodb://${USER}:${PASS}@db/app?tls=true` -> credentials false, tls true; `createIndex(` and `withTransaction(` lines found; `app.get('/healthz'` -> health route; `http://repo-b:8080/` -> hosts ['repo-b'] and hardcoded kind 'host'; the same text with isTest true -> no hardcoded entries.
Files: examples/devops-studio/scripts/detect-code.mjs, tests/devops-studio-inventory.test.ts, examples/devops-studio/scripts/detect-code.d.mts
