# 499-18: check-reader.mjs skips a launch-plan group row

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/devops-studio-reader.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-reader.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: report-template.md asks to group the launch-plan rows (Launch gate, Before launch, First 30 days...). A real report groups them inside the table with a label row such as `| **Launch gate** | | | | | | | | |`, and examples/devops-studio/scripts/check-reader.mjs reported `launch plan row **Launch gate**: no "Done when"` for each label, which is not a step.

1. In the "Done when" rule, skip a data row whose cells other than the first are all empty: it labels a group of rows, it is not a step.
2. Append cases: a table with a row `| **Launch gate** | | |` and a filled step row passes; a step row with its other cells filled but "Done when" empty is still a gap.

Files: examples/devops-studio/scripts/check-reader.mjs, tests/devops-studio-reader.test.ts
