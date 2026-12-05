# 480-38: the Dockerfile user is the final stage's

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): detect-files.mjs keeps one `user` for the whole Dockerfile and never resets it at a `FROM`. In the common multi-stage file
`FROM node:20 AS build` / `USER node` / ... / `FROM node:20-slim` / `COPY --from=build ...` / `CMD ["node","app.js"]`
the shipped image runs as root, yet the fact says `user: 'node'` and DOP11 passes. Docker starts each stage with the user of its base: an external image's own (unknown here, as today), or for `FROM <stage>` the user that stage ended with. `USER ${APP_USER}` is also stored as written.

Read examples/devops-studio/scripts/detect-files.mjs (the Dockerfile loop: `user`, `userLine`, `stageBase`, `args`) and tests/devops-studio-files.test.ts.

1. At each `FROM`, set `user` and `userLine` to the values the referenced stage ended with when the image is a stage name (keep a map stage name -> { user, userLine }, filled when the next `FROM` starts or at the end), otherwise to null. The result's `user`/`userLine` are the final stage's.
2. Resolve `${NAME}`, `${NAME:-default}` and `$NAME` in the USER value with the same ARG map the FROM line uses; a value that still holds a variable is kept as written.
3. Nothing else changes: `inherits`, `from`, `stages` stay as they are.

Tests (append):
- `FROM node:20 AS build\nUSER node\nRUN npm ci\nFROM node:20-slim\nCOPY --from=build /app /app\nCMD ["node","app.js"]\n` gives `user: null`.
- `FROM node:20 AS base\nUSER node\nFROM base\nCMD ["node","app.js"]\n` gives `user: 'node'` with the line of that USER.
- `ARG APP_USER=app\nFROM node:20\nUSER ${APP_USER}\n` gives `user: 'app'`.

Files: examples/devops-studio/scripts/detect-files.mjs, tests/devops-studio-files.test.ts
