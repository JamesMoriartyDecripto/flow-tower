# 480-09: grounding checks new findings; two platform signals stop claiming too much

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 220 lines. Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): evaluation runs of the DevOps Studio on five public repos showed three wrong results. The scripts only READ the target repos.

Read examples/devops-studio/scripts/check-grounded.mjs, platform-signals.mjs, and tests/devops-studio-grounded.test.ts, tests/devops-studio-platform.test.ts, tests/devops-studio-checks.test.ts.

1. check-grounded.mjs: a finding entry in `## Findings` starts at a bold check id (`**DOP12`) or at a bold `**new` (a finding with no check id). Today only `**DOP` entries are checked for a resolving citation, so `new` findings are never checked. Accept both openings (`- ` optional, as now).
2. platform-signals.mjs DATA-BACKUPS `backup-job`: `borg` matched a word inside a long regex list of bot names. Match the tools only as a command: at the start of a line or after whitespace, `;`, `&&`, `|`, `$(` or a YAML `- `/`run:`/`command:`, and followed by a space (`borg create`, `restic backup`, `pg_dump -Fc`).
3. platform-signals.mjs DATA-HOSTING: the step `self-run-db` claimed a self-run production database from any database image in any YAML, including a CI service container and a test compose file. Rename the step to `db-container` (the expert decides dev or production from the path), and skip paths under `.github/workflows/` and `.gitlab-ci.yml`. Update any test that names `self-run-db`; grep cards/ for the name (none expected).
4. examples/devops-studio/checklist.md: in the DOP27 row, change the Tier column from 3 to 2 (a ZAP baseline scan against staging fits tier 2; the SEC-API card already says so); nothing else in that file. tests/devops-studio-checks.test.ts: two existing cases use DOP27 as "a tier-3 check"; switch those assertions to DOP25 (tier 3) and keep their meaning.

Tests (append):
- grounded: a report whose `## Findings` has `- **new · something** ...` citing only `repo/missing.md:3` is not ok and lists the entry in `uncited`.
- platform: a YAML line `- regex: 'nuhk|borg|altavista'` is not a backup-job; `borg create ::{now} /srv` in a .sh file is; a `postgres:16` image in `.github/workflows/ci.yml` gives no DATA-HOSTING signal; in `compose.yml` it gives `db-container`.

Files: examples/devops-studio/checklist.md, examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/platform-signals.mjs, tests/devops-studio-grounded.test.ts, tests/devops-studio-platform.test.ts, tests/devops-studio-checks.test.ts
