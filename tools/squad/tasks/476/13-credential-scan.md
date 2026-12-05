# 476-13: credential scans with a named verify function

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/detect-code.mjs (credentialLookups), examples/devops-studio/scripts/checks-rules.mjs (DOP33), tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts.

On a real repo the credential scan is written as `const sessions = await prisma.session.findMany({ ... })` over several lines, then `for (const session of sessions) { const ok = await verifyRefreshToken(session.refreshToken, token); ... }`: the detector missed it because it matched only `compare(` and `verify(`.
1. In the loop body after a `findMany(` (within 25 lines), any call whose name contains `compare` or `verify` (case-insensitive: `bcrypt.compare(`, `verifyRefreshToken(`, `argon2.verify(`, `comparePassword(`) counts.
2. DOP33 fails when credentialLookups is not empty, whatever the rate limits; evidence: each lookup path and line, note "credential lookup scans rows with a slow compare".
Append tests: the multi-line example above -> one credentialLookup at the findMany line; DOP33 fail on a repo with a limiter and one lookup.

Files: examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts
