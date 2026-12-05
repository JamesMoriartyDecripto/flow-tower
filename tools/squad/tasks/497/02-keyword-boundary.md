# 497-02: a node id that starts with a Mermaid keyword is still checked

Rules: English only; edit only Files; preserve existing work; change only the line this task names and append the new cases; never rewrite or empty the test file. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#497 lead review): examples/devops-studio/scripts/check-grounded.mjs line 65 reads
`const NOT_NODE = /^(?:subgraph|end|classDef|class |style|linkStyle|%%|direction|flowchart)/;`
It has no word boundary, so a node line such as `endpoint["API"]` or `styleguide["Lint"]` is skipped as if it were the keyword `end` or `style`, and a node with no kind there passes unchecked.

1. That line becomes `const NOT_NODE = /^(?:(?:subgraph|end|classDef|class|style|linkStyle|direction|flowchart)\b|%%)/;` (the keywords end at a word boundary; `%%` stays a plain prefix). Change nothing else in the script.
2. Append to tests/devops-studio-workflow.test.ts a new `it('checks nodes whose id starts with a keyword', ...)`: a today diagram `flowchart LR\n  endpoint["API"] --> styleguide["Lint"]:::auto\n  end2["x"]:::manual` with the good target gives a problem list containing `Today: node endpoint has no kind` and no problem about `styleguide` or `end2`; and a line `  end` alone (closing a subgraph) is still not a node.

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-workflow.test.ts
