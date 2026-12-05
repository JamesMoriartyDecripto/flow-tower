# 480-12: large lockfiles, minimum versions and two draining servers

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 230 lines. Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): rerunning the scripts on five public repos after steps 09-11 left four wrong results. The scripts only READ the target repos.

Read examples/devops-studio/scripts/inventory.mjs (walk, read, DRAINING_SERVERS), ecosystems.mjs, checks-rules-runtime.mjs (DOP39), and tests/devops-studio-inventory.test.ts, tests/devops-studio-ecosystems.test.ts.

1. inventory.mjs `walk` drops files over 1 MiB, so a large `package-lock.json` (often over 1 MiB in a monorepo) is absent and DOP02 fails wrongly. Walk lists every file whatever its size; the size limit moves to `read`, which returns null for a file over 1 MiB (its content is never needed: only its existence).
2. DRAINING_SERVERS: add the FastAPI CLI (`fastapi[standard]` as a dependency, or a Dockerfile `CMD`/`ENTRYPOINT` running `fastapi run`; it serves with uvicorn) and Phoenix (`:phoenix` in `mix.exs`; Phoenix drains requests on shutdown by default, with Cowboy's drainer or Bandit's built-in draining).
3. DOP39: some pins are minimums, not the version that runs: the `go` line of go.mod (the toolchain line and the Dockerfile are what runs), pyproject `requires-python` (`>=3.12`), composer `"php": "^8.2"`. Give each pin a `floor: boolean` (true for those three, and for any pin whose text starts with `>=`, `^` or `~`). A floor fails only when a non-floor version of the same ecosystem is below it; non-floor pins keep today's comparison among themselves. Update facts.d.mts and ecosystems.d.mts if the shape changes.

Tests (append):
- inventory: a temp repo with `package.json` (one dependency) and a `package-lock.json` of 1.2 MiB: the manifest's lockfile is `package-lock.json`.
- inventory: `pyproject.toml` with `"fastapi[standard]>=0.115"` gives a shutdown with `via: 'server'`; `mix.exs` with `{:phoenix, "~> 1.7"}` too.
- ecosystems: go.mod `go 1.25.0` and `toolchain go1.27.1` plus a Dockerfile `FROM golang:1.27`: DOP39 does not fail; go.mod `go 1.28` with a Dockerfile `FROM golang:1.27` fails.

Files: examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/ecosystems.mjs, examples/devops-studio/scripts/ecosystems.d.mts, examples/devops-studio/scripts/detect-runtime.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-inventory.test.ts, tests/devops-studio-ecosystems.test.ts
