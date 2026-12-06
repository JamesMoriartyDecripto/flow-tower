# 499-15: check-grounded skips Dropped when it is a level-3 heading

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/devops-studio-grounded.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-grounded.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: report-template.md moved Dropped into the Appendix, as `### Dropped`. examples/devops-studio/scripts/check-grounded.mjs:168 `  const body = reportText.replace(/^## Dropped\s*$[\s\S]*?(?=^## |(?![\s\S]))/m, '');` only skips `## Dropped`, so the citation formats the lead fixed and recorded there would be checked as claims again.

1. Change that line so that the section skipped is `## Dropped` or `### Dropped`, up to the next heading of level 2 or 3 or the end of the text.
2. Append a case next to 'ignores the Dropped section': `## Appendix\n\n### Dropped\n\n- \`api/src/none.js\`\n\n### Next\n` gives no missing citation.

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-grounded.test.ts
