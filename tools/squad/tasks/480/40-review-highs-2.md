# 480-40: test runs that are installs, findings without an id, entrypoints not read

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): the PR review of #479 found three results that claim more than the facts show:
- detect-ci.mjs gives a run the `test` kind when its text holds a bare framework name, so `npm install --save-dev jest` or `pip install pytest` counts as a test run, and DOP01/DOP07 (decided by code) can pass on a job that only installs.
- check-grounded.mjs opens a Findings entry only at a bold check id, a bold `new`, or a heading with either. An entry written `**Missing MFA** · must · S · security` (the template's shape without the id) is never checked for a citation.
- DOP38 judges only shell entrypoints with `exec === false`; one whose script could not be read (`exec === null`) is silently left out, so the lean can be `pass` without knowing how SIGTERM reaches the app.

Read examples/devops-studio/scripts/detect-ci.mjs (`RUN_KINDS`, `makeRun`), check-grounded.mjs (the `uncited` loop), checks-rules-runtime.mjs (DOP38), and tests/devops-studio-ci.test.ts, tests/devops-studio-grounded.test.ts, tests/devops-studio-checks.test.ts.

1. makeRun: before testing the `test` kind, remove install clauses from the text: `(npm|pnpm|yarn|bun) (install|i|add|ci)` and `pip3? install` / `python3? -m pip install` / `uv (add|pip install)` / `poetry add` up to the next `&&`, `;`, `|` or line end. The other kinds still see the whole text.
2. check-grounded, Findings section: an entry also opens at any line that starts with `**` (no bullet). Such an entry whose bold text holds neither a check id nor `new` is checked like the others and, when it has no resolving citation, listed in `uncited`. Sub-bullets (`- **Fix:**`) stay inside their entry as today.
3. DOP38: a shell entrypoint with `exec === null` (not skipped) adds a note `entrypoint script not read: check it forwards SIGTERM` to the evidence; it is not a failure.

Tests (append):
- ci: a run `npm install --save-dev jest` has no `test` kind; `npm ci && npx jest` has it; `pip install pytest && pytest` has it.
- grounded: `## Findings\n\n**Missing MFA** · must · S · security\n- no citation\n` gives one `uncited`.
- checks: DOP38 with a shell entrypoint `{ path: 'Dockerfile', line: 3, exec: null }` and a SIGTERM handler has evidence with the note "entrypoint script not read".

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, tests/devops-studio-ci.test.ts, tests/devops-studio-grounded.test.ts, tests/devops-studio-checks.test.ts
