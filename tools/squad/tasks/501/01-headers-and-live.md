# 501-01: script headers say what the scripts check; the live test covers the lead's later commands

Rules: English only; edit only Files; comments say why; no new dependencies; change no behaviour of any script. Append new cases to tests/devops-studio-live.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-live.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: a read-only review (#501) found that the header comments of two scripts describe less than the code does, a type declaration misses an export, and the live test never runs the commands that were wrong in examples/devops-studio/prompts/lead.md (they lit nothing until #501 fixed the paths).

1. examples/devops-studio/scripts/check-reader.mjs lines 2-3, current text: `// Checks a report against the reader needs in report-template.md: its sections, the first page, and the` / `// Glossary. Three readers scored a real report 4 to 6 of 10 on exactly these points.` Rewrite them to name everything the script checks: the template's sections with the diagram kind each one needs, the first page (no internal code, at most 30 lines), the Glossary, the launch plan's "Done when" column, and the readers' scores (`--readers`). Keep the sentence about the three readers.
2. examples/devops-studio/scripts/check-drafts.mjs lines 2-3, current text: `// The gate before a drafted runbook or deploy script reaches a reviewer: a reference to a file` / `// no repo or draft has, and shell steps that fail when the same deploy runs a second time.` Add the other checks the code makes (read the file): a devDependency tool called after an install that omits dev dependencies, a git-ignored build output never built on the host, and a Prisma schema whose generators are not all generated. Update the doc comment in examples/devops-studio/scripts/check-drafts.d.mts the same way.
3. examples/devops-studio/scripts/detect-code.mjs line 33 exports `FAIL_STATUS` (a RegExp, imported by detect-health.mjs); declare it in examples/devops-studio/scripts/detect-code.d.mts as `export const FAIL_STATUS: RegExp;` with a one-line doc comment.
4. Append to the existing `it.each` of Bash commands in tests/devops-studio-live.test.ts (the array that holds the inventory.mjs and check-grounded.mjs rows) these rows, with RUN the file's constant:
   - `node examples/devops-studio/scripts/check-drafts.mjs ${RUN}/drafts ${RUN}` → `['panel.lead', 'synthesis.drafts_run']`
   - `node examples/devops-studio/scripts/check-reader.mjs ${RUN}/report.md --template examples/devops-studio/report-template.md --readers ${RUN}/readers` → `['panel.lead', 'synthesis.readable']`
   - `node examples/devops-studio/scripts/repos.mjs list acme --run ${RUN}` → `['intake.org', 'panel.lead']`
   - `node examples/devops-studio/scripts/repos.mjs check --run ${RUN}` → `['intake.allrepos', 'intake.org', 'panel.lead']`
   - `node examples/devops-studio/scripts/plan.mjs --run ${RUN}` → `['inventory.plan', 'panel.lead']`
   - `node examples/devops-studio/scripts/ready.mjs ${RUN}/facts.json` → `['inventory.ready', 'panel.lead']`

Files: examples/devops-studio/scripts/check-reader.mjs, examples/devops-studio/scripts/check-drafts.mjs, examples/devops-studio/scripts/check-drafts.d.mts, examples/devops-studio/scripts/detect-code.d.mts, tests/devops-studio-live.test.ts
