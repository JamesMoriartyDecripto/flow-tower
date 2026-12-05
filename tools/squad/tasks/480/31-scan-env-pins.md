# 480-31: actionlint without a working shellcheck, env files, floating tags, Travis versions

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the fourth evaluation round (seven runs) found, in five of them, that actionlint stops with exit 3 when the `shellcheck` it calls is broken (a version-manager shim with no version set), so the scan of the repo's workflows is recorded as "not run" although `actionlint -shellcheck=` (shellcheck turned off) runs cleanly. It also found:
- committed env files named `.env.e2e_test`, `.env.ce_dev`, `.env.ce_test`, `.env.load` or `.env.local` are not seen as dev or test files, so DOP12 lists some committed env files and not others;
- an example file without a leading dot (`podman/env.sample`, `app.env.example`) is not an example, so DOP34 reports "no example file";
- `FROM node:alpine` counts as pinned by tag, though a tag with no version number (alpine, slim, lts-alpine, stable) moves like `latest`;
- a single-stage Dockerfile alone fails DOP11, a blocker about running unprivileged and supervised; single-stage is neither;
- the Node version a `.travis.yml` tests with (`node_js: '12'`) is not read, so DOP39 missed that CI tests Node 12 while the image floats.
The scripts only READ the target repos.

Read examples/devops-studio/scripts/scanners.mjs (exec, viaJson, actionlint), checks-rules.mjs (devOnly), detect-files.mjs (EXAMPLES, Dockerfile FROM pinning), checks-rules-runtime.mjs (DOP11), detect-runtime.mjs (runtimeVersions), ecosystems.mjs, and tests/devops-studio-scanners.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-files.test.ts, tests/devops-studio-runtime.test.ts.

1. scanners.mjs, actionlint: when the first run fails with exit status 3 (not "not installed"), run it once more with `-shellcheck=` added; if that run gives JSON, the result is `{ ran: true, findings, note: 'shellcheck did not run' }`; otherwise keep today's failure. Exit 1 (findings) stays as today.
2. checks-rules.mjs `devOnly`: an env file `.env.<suffix>` (also under `config/`) is dev or test only when the suffix contains one of dev, development, test, ci, e2e, load, local as a part separated by `.`, `_` or `-` (`.env.e2e_test`, `.env.ce_dev`, `.env.load`, `.env.local`); `.env.production` and `.env` are not.
3. detect-files.mjs EXAMPLES: also `env.example|sample|template` with no leading dot and `<name>.env.example|sample|template` (`podman/env.sample`, `app.env.example`).
4. detect-files.mjs FROM pinning: a tag with no digit (`alpine`, `slim`, `lts-alpine`, `stable`, `bookworm`) is `pinned: 'none'`; a tag with a digit (`20-alpine`, `3.12-slim`) stays `'tag'`; a digest stays `'digest'`.
5. checks-rules-runtime.mjs DOP11: "single-stage build" becomes a note in the evidence, not a failure entry; a Dockerfile whose only problem is being single-stage no longer fails DOP11. A Dockerfile that extends another image the repo builds (`inherits` is set) gets no single-stage note at all.
6. detect-runtime.mjs: local composite actions (`.github/actions/*/action.yml` and `action.yaml`) are read for CI versions as workflows are (a `node-version: v24.x` there counts). `.travis.yml` is read for CI versions with the key `node_js:` (scalar, inline list or `- ` list, as the GitHub key is read), feeding the same CI versions DOP39 compares.

Tests (append):
- scanners: with a fake `actionlint` on PATH (a temp dir script) that exits 3 unless `-shellcheck=` is among its arguments, and then prints `[]`, the actionlint result is `ran: true` with the note `shellcheck did not run`.
- checks (through DOP12, devOnly is not exported): with gitleaks clean and committed, not ignored env files `.env.e2e_test`, `.env.ce_dev`, `.env.load`, `config/.env.local`, each gets the dev-or-test note and none gets ".env file not git-ignored"; a committed `.env.production` gets ".env file not git-ignored".
- files: env files `podman/env.sample` and `app.env.example` are examples; `.env.example` still is.
- files: `FROM node:alpine` is `pinned: 'none'`; `FROM node:20-alpine` is `'tag'`.
- checks: DOP11 on a Dockerfile with `USER node`, a pinned base, one stage and a supervisor is not `fail`, and its evidence has a "single-stage build" note.
- runtime: `.github/actions/node-install/action.yml` with `node-version: v24.x` gives a CI version `v24.x`.
- runtime: a `.travis.yml` with `node_js:\n  - '12'\n` gives a CI version `12` from `.travis.yml`.

Files: examples/devops-studio/scripts/scanners.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, examples/devops-studio/scripts/detect-runtime.mjs, tests/devops-studio-scanners.test.ts, tests/devops-studio-checks.test.ts, tests/devops-studio-files.test.ts, tests/devops-studio-runtime.test.ts
