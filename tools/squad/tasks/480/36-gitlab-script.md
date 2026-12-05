# 480-36: GitLab script given as a string or a block

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): GitLab CI accepts a job's `script` as a list, as a single string (`script: npm test`) or as a block scalar (`script: |` with the commands on the indented lines below). detect-ci.mjs `runs()` reads only the list form, so a `.gitlab-ci.yml` written with the other two shows no test, lint or audit run, and DOP01, DOP07 and the related checks fail on a repo that runs them. The same goes for `before_script` and `after_script`, which the list form does not read either.

Read examples/devops-studio/scripts/detect-ci.mjs (`runs`, the gitlab branch, the `block` helper the GitHub branch uses for `run: |`) and tests/devops-studio-ci.test.ts.

1. In the gitlab branch of `runs()`, match `script`, `before_script` and `after_script` keys (`^(\s*)(?:before_|after_)?script:\s*(.*)$`). Value empty: the list form as today. Value `|` or `>` (with an optional `+`/`-`): each non-blank line of the indented block below is a run, as the GitHub `run: |` branch does with `block`. Any other value: one run, the value unquoted.
2. Nothing else changes.

Tests (append, through `parseGitlabCi`):
- `test:\n  script: npm test\n` gives a run whose kinds include `test`;
- `test:\n  script: |\n    npm ci\n    npm test\n` gives runs that include a `test` kind on line 4;
- `test:\n  before_script:\n    - npm audit --audit-level=high\n  script:\n    - npm test\n` gives runs with an `audit` kind and a `test` kind (`before_script` is read, the list form still works).

Files: examples/devops-studio/scripts/detect-ci.mjs, tests/devops-studio-ci.test.ts
