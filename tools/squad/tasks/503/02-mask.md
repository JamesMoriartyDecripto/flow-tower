# 503-02: the repo-path finding masks secrets like every other line finding

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/check-example.test.ts; never rewrite or empty an existing test. Verify: run tests/check-example.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: review of step 01 (#503). In src/cli/check-example.ts the new `repo-path` finding is pushed as `text: raw.trim().slice(0, 200)`, while every other line finding goes through `maskSecrets` (scanText's `add`: `maskSecrets(raw.trim()).slice(0, 200)`). A line holding both the repo path and a token would print the token in the report.

1. Build the `repo-path` finding's text with `maskSecrets(raw.trim()).slice(0, 200)`, as `scanText` does.
2. Compute the needle (`examples/${basename(dir)}/`) once before the file loop instead of once per file.
3. Append a case: a `prompts/main.md` line `node examples/<its folder name>/scripts/x.mjs --key sk-` followed by 20 letters fails with a `repo-path` finding whose text does not contain those 20 letters (`--json`).

Files: src/cli/check-example.ts, tests/check-example.test.ts
