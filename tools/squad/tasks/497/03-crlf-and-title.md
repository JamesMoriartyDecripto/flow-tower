# 497-03: the workflow check reads CRLF reports and a title after a BOM or blank lines

Rules: English only; edit only Files; preserve existing work; change only the two lines this task names and append the new cases; never rewrite or empty the test file. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#497 review): in examples/devops-studio/scripts/check-grounded.mjs,
- line 80, `const block = /^```mermaid[ \t]*\n([\s\S]*?)^```[ \t]*$/m.exec(text);`, needs `\n` right after the opening fence, so a report with CRLF line endings gets `Today: no mermaid block` though the diagram is there;
- line 204, `const workflow = reportText.startsWith('# Going to production') ? checkWorkflow(reportText) : [];`, skips the whole check when the report starts with a byte order mark or blank lines.

1. Line 80: accept an optional `\r` before the newline after the opening fence and before the end of the closing fence line (`[ \t]*\r?\n` and `[ \t]*\r?$`).
2. Line 204: the condition becomes `reportText.replace(/^﻿/, '').trimStart().startsWith('# Going to production')`.
3. Append to tests/devops-studio-workflow.test.ts two new `it`: the good report from the existing helper with every `\n` replaced by `\r\n` gives `[]` from `checkWorkflow`; and `checkGrounded('﻿\n\n# Going to production: x\n\nno section\n', { repos: [] })` has `workflow` `['no DevOps workflow section']` and `ok` false.

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-workflow.test.ts
