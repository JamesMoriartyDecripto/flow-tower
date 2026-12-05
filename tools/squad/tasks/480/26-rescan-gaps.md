# 480-26: script chains two deep, testing folders, Joi keys

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines (new logic goes in its own detect-*.mjs file, not in inventory.mjs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the rescan of six public repos after step 25 left three misses:
- a CI step runs `bash scripts/tests-start.sh`, which runs `bash scripts/test.sh`, which runs `coverage run -m pytest tests/`: the test was not seen, because repo scripts are followed one level only, so DOP08 and DOP07 missed the real test job;
- `docker/testing/compose.yml` was read as production compose;
- `Joi.object().keys({ JWT_SECRET: ... })` gave no env reads.
The scripts only READ the target repos.

Read examples/devops-studio/scripts/detect-ci.mjs (how `run` follows repo scripts), ecosystems.mjs (isTestPath), detect-code.mjs (schema env reads), and tests/devops-studio-ci.test.ts, tests/devops-studio-ecosystems.test.ts, tests/devops-studio-code.test.ts.

1. detect-ci.mjs: follow repo scripts up to two levels deep (a script that runs another repo script), resolving each relative to the directory the previous one ran in (the step's working-directory first), never outside the repo, never the same file twice. `coverage run -m pytest` and `python -m pytest` are kind `test`.
2. ecosystems.mjs isTestPath: a folder named `testing` counts like `test`.
3. detect-code.mjs: `Joi.object().keys({ KEY: ...` gives the same schema keys as `Joi.object({ KEY: ...`.

Tests (append): a step `run: bash scripts/a.sh` with `working-directory: backend`, where `backend/scripts/a.sh` runs `bash scripts/b.sh` and `backend/scripts/b.sh` runs `coverage run -m pytest tests/`, is kind test; a script that calls itself does not loop; `isTestPath('docker/testing/compose.yml')` is true; `const s = Joi.object().keys({\n  JWT_SECRET: Joi.string(),\n})` validated by `s.validate(process.env)` gives env read JWT_SECRET.

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/ecosystems.mjs, examples/devops-studio/scripts/detect-code.mjs, tests/devops-studio-ci.test.ts, tests/devops-studio-ecosystems.test.ts, tests/devops-studio-code.test.ts
