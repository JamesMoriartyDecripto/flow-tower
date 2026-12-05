# 480-46: a pm2 app whose user is unknown leaves DOP11 open

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): DOP11 notes "pm2 runs as the user who starts it: check it is not root" for a pm2 app with no `user`, then can still return `pass` with "unprivileged and supervised", a claim nothing verified. An image whose user is only inherited, or only covered by a manifest, already leaves the check `open` (the `inherited` flag).

Read examples/devops-studio/scripts/checks-rules-runtime.mjs (DOP11) and the DOP11 cases in tests/devops-studio-runtime.test.ts and tests/devops-studio-checks.test.ts.

1. When that pm2 note is pushed, set `inherited = true`, so with no failure the result is `open` with the notes. Nothing else changes; a failure still wins.
2. Update an existing assertion only where it expected `pass` for a pm2 app with no user.

Tests (append): DOP11 on a repo whose only supervisor is `{ kind: 'pm2', path: 'ecosystem.config.js', line: 2, user: null, restartLimit: true, homePaths: [] }` and no Dockerfile is `open` with the pm2 note.

Files: examples/devops-studio/scripts/checks-rules-runtime.mjs, tests/devops-studio-runtime.test.ts, tests/devops-studio-checks.test.ts
