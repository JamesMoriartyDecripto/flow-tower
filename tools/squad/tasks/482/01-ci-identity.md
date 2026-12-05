# 482-01: check-example skips the machine's names on CI

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases. Write the minimum. TypeScript as the file already is, no new dependencies. Comments explain why. Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#482): `check-example` reports the current machine's username and hostname as private identities. On a CI runner the user is a generic name (`runner` on GitHub-hosted runners), so an example that talks about CI runners fails the CI step "check-example on example folders this PR adds". The machine there belongs to the CI provider: its names say nothing private.

Read src/cli/check-example.ts (the identities block, near "Short names") and tests/check-example.test.ts (the `check` helper and cleanEnv).

1. In src/cli/check-example.ts, push the hostname and username identities only when the `CI` environment variable is unset or empty (read it with `import { env } from 'node:process'`). Add a one-line comment saying why. Nothing else changes.
2. Let the test helper take an optional env: `check(dir, ...args)` keeps its behaviour; add a second helper or an options argument so a test can pass `{ CI: 'true' }` or remove `CI` (the suite itself runs under `CI=true` on GitHub, so the "without CI" case must delete `CI` from the env it passes).

Tests (append; skip both with `it.skipIf(userInfo().username.length <= 3)` since short names are ignored anyway):
- a valid example folder whose prompt file contains the current username: with `CI` removed from the env, check-example reports a `username` finding;
- the same folder with `CI=true`: no `username` finding.

Files: src/cli/check-example.ts, tests/check-example.test.ts
