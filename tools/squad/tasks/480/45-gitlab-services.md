# 480-45: GitLab services count only in a job that runs tests

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): for GitHub, detect-ci.mjs counts a `services:` container or a `docker compose up` only inside a job that runs tests (`jobServices`). For GitLab, `services(lines)` counts every one in the file, so a `services:` block in a deploy or build job makes DOP08 ("integration tests against a real database") look covered. The code's own comment says GitLab jobs are not parsed.

Read examples/devops-studio/scripts/detect-ci.mjs (`services`, `jobServices`, `declared`, `runs`, `parseGitlabCi`) and tests/devops-studio-ci.test.ts.

1. GitLab jobs: a top-level key (indent 0, a `key:` line) that is not one of `stages`, `variables`, `default`, `include`, `workflow`, `image`, `services`, `cache`, `before_script`, `after_script` and does not start with `.` is a job, ending at the next indent-0 line. `services` and `image` given under `default:` or at top level apply to every job.
2. GitLab services: keep `{ image, line, job }` entries only for jobs whose runs (the runs `runs()` already returns, by line) include a `test` kind: the job's own `services:` (via `declared` on its lines), the top-level or `default:` ones, and a `docker compose up` line in that job before or on its test line. Drop the old whole-file `services()` (and its comment) if nothing else uses it.

Tests (append, through `parseGitlabCi`):
- `deploy:\n  services:\n    - postgres:16\n  script:\n    - ./deploy.sh\n` has no services.
- `test:\n  services:\n    - postgres:16\n  script:\n    - npm test\n` has one service `postgres:16` with job `test`.
- `default:\n  services:\n    - mongo:7\ntest:\n  script:\n    - npm test\n` has one service `mongo:7`.

Files: examples/devops-studio/scripts/detect-ci.mjs, tests/devops-studio-ci.test.ts
