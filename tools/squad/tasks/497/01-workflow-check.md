# 497-01: check-grounded checks the DevOps workflow diagrams of a report

Rules: English only; edit only Files; preserve existing work; do not change existing behaviour or existing tests; plain functions, comments say why. JavaScript ESM in the script, TypeScript under vitest in the test, no new dependencies. `npm run typecheck` covers tests. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#497): the report now opens with a `## DevOps workflow` section (see examples/devops-studio/report-template.md, section "DevOps workflow"): two Mermaid flowcharts, `### Today` and `### Target for production`, where every node is defined once as `id["label"]:::auto`, `:::manual` or `:::missing`, and the target has no `missing` node. A script must check that shape, so a model cannot skip it. check-grounded.mjs also runs on experts' findings files, which have no such section: the check applies only to a report, recognised by its first line starting with `# Going to production`.

Read examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, the "DevOps workflow" section of examples/devops-studio/report-template.md, and tests/devops-studio-grounded.test.ts (for style only: do not edit it).

1. In check-grounded.mjs, add and export `checkWorkflow(reportText)` returning an array of problem strings (empty when fine):
   - The section is the text after a line `## DevOps workflow` up to the next line starting with `## ` or the end. None: `['no DevOps workflow section']` and stop.
   - Inside it, the subsection under a line starting with `### Today` (up to the next `### ` or the end), and the one under a line starting with `### Target`. A missing one gives `no Today diagram` / `no Target diagram`.
   - In each subsection, the first fenced block opened by a line ```` ```mermaid ```` and closed by a line ```` ``` ````. None: `<Today|Target>: no mermaid block`. Its first non-empty line must start with `flowchart`, else `<Today|Target>: not a flowchart`.
   - Node definitions: in the block's lines, skipping lines whose trimmed text starts with `subgraph`, `end`, `classDef`, `class `, `style`, `linkStyle`, `%%`, `direction` or `flowchart`, every match of an id (`[A-Za-z_][\w-]*`) directly followed (optional spaces) by an opening shape `[`, `(` or `{` (possibly doubled, like `([`, `[(`, `((`, `{{`, `[[`), a label (quoted `"..."` or unquoted without brackets), the closing shape, then an optional `:::kind`. Mermaid edge text such as `-->|label|` and `-- label -->` is not a node.
   - A node without `:::kind` gives `<Today|Target>: node <id> has no kind`; a kind other than `auto`, `manual`, `missing` gives `<Today|Target>: node <id> has unknown kind <kind>`. A diagram with no node definition gives `<Today|Target>: no nodes`.
   - In the Target diagram, a node of kind `missing` gives `Target: missing step <id>`.
2. `checkGrounded` returns a new field `workflow`: `checkWorkflow(reportText)` when the report's first line starts with `# Going to production`, otherwise `[]`. `ok` is also false when `workflow` is not empty. The CLI prints each as `workflow: <problem>` before the final line; `--json` includes the field. Update check-grounded.d.mts: `workflow: string[]` in GroundedResult and the declaration of `checkWorkflow(reportText: string): string[]`.
3. New file tests/devops-studio-workflow.test.ts, importing from '../examples/devops-studio/scripts/check-grounded.mjs'. Build texts in the test; a helper `report(today, target)` gives `# Going to production: x\n\n## Summary\n\nok\n\n## DevOps workflow\n\n### Today\n\n```mermaid\n<today>\n```\n\n### Target for production\n\n```mermaid\n<target>\n```\n\n## Launch plan\n`. A good diagram: `flowchart LR\n  subgraph code["Code"]\n  a["Commit"]:::manual --> b("CI checks"):::auto\n  end\n  b -->|green| c{"Review"}:::missing\n  classDef auto fill:#d7f0dd\n  classDef manual fill:#fff1c2\n  classDef missing fill:#fde2e2`, and the same without `:::missing` (`:::manual` instead) for a good target. Cases:
   - good today and good target: `checkWorkflow` gives `[]`, and `checkGrounded(text, { repos: [] })` has `ok` true and `workflow` `[]`;
   - a report title with no workflow section: `['no DevOps workflow section']`, and `checkGrounded` `ok` false;
   - no Target subsection: contains `no Target diagram`;
   - Today block missing (text instead of a fence): contains `Today: no mermaid block`;
   - `sequenceDiagram` instead of `flowchart LR`: contains `Today: not a flowchart`;
   - `x["Deploy"]` with no kind in today: contains `Today: node x has no kind`;
   - `x["Deploy"]:::red`: contains `Today: node x has unknown kind red`;
   - the good today diagram used as the target: contains `Target: missing step c`;
   - the subgraph title `code`, the edge label `green` and the classDef lines are never reported as nodes (the good case proves it: no `has no kind` problem);
   - a findings file (`# CI/CD findings\n\nno section`) through `checkGrounded(text, { repos: [] })`: `workflow` `[]` and `ok` true;
   - the CLI (`spawnSync('node', ['examples/devops-studio/scripts/check-grounded.mjs', <report file>, <facts file>])`, facts `{"repos":[]}` written to a temp folder from `mkdtempSync(join(tmpdir(), 'wf-'))`) on a report with no workflow section exits 1 and its stdout contains `workflow: no DevOps workflow section`.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-workflow.test.ts +
