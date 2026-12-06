# 499-19: check-reader.mjs takes --template and --readers together

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/devops-studio-reader.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-reader.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: examples/devops-studio/prompts/lead.md runs `node scripts/check-reader.mjs <run>/report.md --template <studio>/report-template.md --readers <run>/readers`, but the CLI in examples/devops-studio/scripts/check-reader.mjs (lines 167-185) accepts either `--readers <dir>` alone or `<report> --template <template>`, and prints the usage for the documented form.

1. Parse the arguments as: a report path, `--template <path>`, and optionally `--readers <dir>`, the two flags in any order after the report. With a report and a template, print the report's gaps; with `--readers` too, also print one line per reader as now; the result is `readable` (exit 0) only when there are no gaps and every reader passes, otherwise `not readable: <n> gaps` with readers below the bar counted as gaps (exit 1). Keep `--readers <dir>` alone working as it does now. Anything else prints a usage that shows the full form and exits 2.
2. Append cases: the full form with a passing report and three passing readers exits 0; the same with one reader at 7/10 exits 1 and prints that reader's line; `--readers` before `--template` works the same; a missing template value exits 2.

Files: examples/devops-studio/scripts/check-reader.mjs, tests/devops-studio-reader.test.ts
