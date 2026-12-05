# 476-20: fourth review and security pass

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/detect-ci.mjs (redactCommand), checks-rules.mjs (DOP01, DOP05, DOP07), scanners.mjs (CLI guard) and their tests.

Fourth review and security pass, each finding verified in the code. Fix at the cause; append tests (never rewrite the files).
1. (security) redactCommand leaves quoted credentials: `--password "my secret"`, `--token 'abc def'`, `PASSWORD="x y"`, `-p "pw"`, `token="..."`. Mask the whole quoted value (single or double quotes, spaces included) after the same keys; keep `$VAR` and `${{ ... }}` references unmasked.
2. DOP01 passes on any run line containing the word "check" (`git check-ignore`, `echo check`). Use one test-command matcher shared with DOP07: `npm test`, `npm run test*`, `npm run check*`, `pnpm|yarn test`, `node --test`, `pytest`, `vitest`, `jest`, `go test`, `cargo test`, `mvn test`, `gradle test`, `tofu|terraform validate`.
3. DOP05: `idToken` must be read on the same workflow file as the cloud login action (`c.path === login.path`), not on any workflow.
4. scanners.mjs CLI guard: `process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)`, as in checks.mjs.
Tests: each quoted form above is masked and `${{ secrets.T }}` kept; a PR workflow whose only run is `git check-ignore x` -> DOP01 fail; `npm run check:all` -> pass; DOP05 with the login in a.yml without id-token and id-token in b.yml -> fail.

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/scanners.mjs, tests/devops-studio-ci.test.ts, tests/devops-studio-checks.test.ts
