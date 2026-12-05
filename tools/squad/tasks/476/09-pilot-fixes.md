# 476-09: fixes from the run on real repos

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/inventory.mjs, detect-files.mjs (guessRoles), detect-code.mjs (hosts, scanSource), checks-rules.mjs, and their tests.

A run on five real repos found these defects. Fix each at its cause; append a test case for each to the existing test files (never rewrite them).
1. Context roles keep only the first role: `` `x` (mcp-server, service) `` must give ['mcp-server', 'service'] (split the parenthesis on commas, trim).
2. A role 'mcp-server' always implies 'service' (add it in one place that both guessed and context roles go through).
3. guessRoles misses MCP servers whose manifest depends on a package under the `@modelcontextprotocol/` scope (e.g. @modelcontextprotocol/server): any dependency starting with `@modelcontextprotocol/` counts.
4. The mcp facts are computed before the context roles are applied, so they stay null: compute them from the scan for every repo and set `mcp` to null only after the final roles are known, when they lack 'mcp-server'.
5. Evidence from test files decides checks: in inventoryRepo, files where isTest is true feed only the tests facts; uris, indexes, transactions, writeConcern, health, hardcoded, hosts, envReads, bootCheck, requestId, redaction, rateLimits, credentialLookups, shutdown and mcp facts come from non-test files only.
6. Hosts under reserved names are not real hosts: skip hostnames ending in `.invalid`, `.test`, `.example`, `.localhost`, `.local`, and `localhost` (RFC 2606, RFC 6761).
Tests: inventory (temp repos): the context role list; mcp-server implies service; a package.json with @modelcontextprotocol/server -> mcp-server; a credentialed URI only under src/__tests__/ -> mongo.uris empty; detect-code: `https://cdn.test.invalid/x.png` and `http://api.test/` give no hosts.

Files: examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/detect-files.d.mts, tests/devops-studio-inventory.test.ts, tests/devops-studio-code.test.ts
