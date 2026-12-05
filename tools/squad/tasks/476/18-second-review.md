# 476-18: second review and security pass

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/scanners.mjs, check-grounded.mjs, checks.mjs, checks-rules.mjs, and their tests.

Second review and security pass, each finding verified in the code. Fix at the cause; append tests (never rewrite the files).
1. scanners.mjs osv-scanner: exit 128 is a clean "no packages" result only when its output (stdout or stderr) contains "no package sources found" (case-insensitive); any other exit 128 is { ran: false, reason: 'osv-scanner failed (exit 128)' }.
2. scanners.mjs: never store raw scanner stderr in facts. Failure reasons are fixed text plus the exit code (`gitleaks failed (exit 1)`, `config not found: <path>`, `not installed`, `output not JSON`).
3. check-grounded.mjs: a line below 1, or a range whose start is above its end, is missing with reason "bad line"; use the existing `git` helper for the `git show` call too (no second copy of its options).
4. checks-rules.mjs: example env files are recognised from the `example` field of env_files (set by detect-files), not by a regex on the whole path, so `templates/.env` is a real env file.
5. checks.mjs: `--out` and `--checklist` without a value, or followed by another `--flag`, exit 1 with a usage message.
Tests: a fake osv exiting 128 with "no package sources found" -> ran true; exiting 128 with other text -> ran false; a failing fake gitleaks that prints "SECRET_TEXT" on stderr -> the reason does not contain it; `repo/a.js:0` and `repo/a.js:5-2` -> bad line; `templates/.env` not ignored -> DOP12 fails; `checks.mjs facts.json --out` -> exit 1.

Files: examples/devops-studio/scripts/scanners.mjs, examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/checks-rules.mjs, tests/devops-studio-scanners.test.ts, tests/devops-studio-grounded.test.ts, tests/devops-studio-checks.test.ts
