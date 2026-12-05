# 480-07: the edge proxy configured by container labels

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/platform-signals.mjs and tests/devops-studio-platform.test.ts.

A common setup configures the edge proxy through container labels, with no proxy config file: Traefik labels in a compose file (`traefik.http.routers.<name>.rule=...`) and Caddy Docker Proxy labels (`caddy: example.com`, `caddy.reverse_proxy:`). The detector misses it.
1. Append to PLATFORM_SIGNALS: TOPO-EDGE · proxy · text `^\s*-?\s*["']?(traefik\.http\.routers\.|caddy(\.reverse_proxy)?:)` in `(^|/)(docker-)?compose[^/]*\.ya?ml$`.
Tests (append): a compose.yml with a service whose labels include `- traefik.http.routers.api.rule=Host(\`api.example.com\`)` gives TOPO-EDGE proxy with the line of that label; a compose.yml without labels does not.

Files: examples/devops-studio/scripts/platform-signals.mjs, tests/devops-studio-platform.test.ts
