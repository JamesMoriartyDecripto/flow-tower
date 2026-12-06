# 499-16: check-reader.mjs checks that every diagram of the template is drawn

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/devops-studio-reader.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-reader.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: examples/devops-studio/report-template.md draws a Mermaid diagram in four sections (the DevOps workflow Today and Target for production, the new Tools map, the Launch plan gantt). A report once dropped its system diagram when it was cut for length, and a reader asked for a map of the tools after the table. Read examples/devops-studio/scripts/check-reader.mjs.

1. In `readerGaps`, for every heading of the template (a line starting with `## ` or `### `, outside fences) whose section, from that heading to the next line starting with `#`, contains a fence opening with ```mermaid, take the kind of diagram: the first word of the first non-empty line inside that fence that is not a `%%` line (`flowchart`, `gantt`, `graph`...). The report's section under the same heading line must contain a ```mermaid fence whose first such word is the same. Gap: `<heading line>: no <kind> diagram`. A heading missing from the report is already a section gap: give no diagram gap for it.
2. Append cases: a template section `### Tools map` with a flowchart fence and a report whose `### Tools map` has a flowchart passes; the same report section with only a table gives `### Tools map: no flowchart diagram`; a report section with a gantt where the template has a flowchart gives the same gap; a template section with no fence asks for nothing.

Files: examples/devops-studio/scripts/check-reader.mjs, tests/devops-studio-reader.test.ts
