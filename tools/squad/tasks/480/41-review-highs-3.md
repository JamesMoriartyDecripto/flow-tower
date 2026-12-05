# 480-41: DOP12 without gitleaks, entrypoint scripts in exec form, label lines in findings

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): the PR review of #479 found three more results that claim less or more than the facts show:
- DOP12 returns `not-run` as soon as gitleaks did not run, so a committed, non-ignored `.env` file (which needs no scanner) is not reported.
- detect-container.mjs `shellEntrypoints` keeps only the last CMD or ENTRYPOINT line. In the common `ENTRYPOINT ["docker-entrypoint.sh"]` + `CMD ["node","app.js"]` the entrypoint script, which is PID 1, is never judged, and an exec-form entrypoint whose first word is a repo script is skipped because it is not a shell name.
- check-grounded.mjs (step 40) opens a Findings entry at every bullet-less line starting with `**`; a label line such as `**Evidence:**` or `**Fix**:` under a `###` finding would open an empty entry and split the finding from its citations.

Read examples/devops-studio/scripts/checks-rules.mjs (DOP12), detect-container.mjs (`shellEntrypoints`, `scriptExecs`), check-grounded.mjs (the `uncited` loop), and tests/devops-studio-checks.test.ts, tests/devops-studio-runtime.test.ts (shellEntrypoints cases), tests/devops-studio-grounded.test.ts.

1. DOP12 when gitleaks did not run: compute the `.env file not git-ignored` entries as today; if any, `fail` with them plus a note `gitleaks not run`; otherwise `not-run` as today.
2. shellEntrypoints: judge the last `ENTRYPOINT` line when there is one, else the last `CMD` line. In exec form, when the first word is not a shell but resolves to a file in the repo (relative to the Dockerfile's folder, or as given, as the shell branch does) whose first line is a `#!` naming sh, bash, ash or dash, judge that script with `scriptExecs` and record it as `script`. Everything else is unchanged (a non-script exec form is still skipped, the migrate detection stays).
3. check-grounded: a bullet-less line starting with `**` opens an entry only when it is not a label: not `**<text>:**` and not `**<text>**:`.

Tests (append):
- checks: DOP12 with gitleaks `{ ran: false }` and an env file `{ path: '.env', ignored: false, example: false }` is `fail` with notes containing ".env file not git-ignored" and "gitleaks not run"; with no env file it stays `not-run`.
- runtime: a Dockerfile `FROM node:20\nCOPY docker-entrypoint.sh /\nENTRYPOINT ["docker-entrypoint.sh"]\nCMD ["node","app.js"]\n` with `docker-entrypoint.sh` = `#!/bin/sh\nnode migrate.js\nnode app.js\n` gives one entry with `script: 'docker-entrypoint.sh'`, `exec: false`, line 3; with `exec "$@"` as the last line, `exec: true`.
- grounded: `## Findings\n\n### F1 · DOP24 · x\n**Evidence:** see below\n- \`api/src/a.js:1\`\n` gives no `uncited` (with `api/src/a.js` existing in the test repo as the other grounded tests set it up).

Files: examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/detect-container.mjs, examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-checks.test.ts, tests/devops-studio-runtime.test.ts, tests/devops-studio-grounded.test.ts
