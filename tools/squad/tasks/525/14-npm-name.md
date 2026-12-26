# 525-14: nothing we ship installs a package name we do not own

Rules: English only; edit only the files named below; no lint or type suppression; comments only of the kinds the style rules keep.
Read integrations/hub/github-actions.yml, docs/realtime.md line 44, package.json (repository), tests/no-suppressions.test.ts (a test that reads the repo's own files).
Verify: `run typecheck`, then `run test` on tests/npm-name.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why: the package is not published on npm (`npm view flow-tower` answers 404), so anyone can register the name. integrations/hub/github-actions.yml runs `npm i -g flow-tower || true`: on the day someone else publishes that name, their code runs in the CI job of whoever copied the file, beside its hub token.

1. integrations/hub/github-actions.yml: replace the install with a step before the emit step, `uses: actions/checkout@v4` with `repository: JamesMoriartyDecripto/flow-tower`, `ref: v0.22.0`, `path: flow-tower` and `persist-credentials: false`, and call `node flow-tower/bin/flow-tower.js emit` with the same arguments (emit needs no npm install). Drop the `npm i` line and its comment; one comment on the new step says the package is not on npm, so the CLI comes from a tagged checkout.
2. New tests/npm-name.test.ts: over the files git tracks in skills, docs, integrations, src, bin, tools/squad (not tools/squad/tasks), examples (not examples/release-auditor/reports) and README.md, no line tells the reader or a machine to run `npx flow-tower`, `npx -y flow-tower` or `npm i|install|exec … flow-tower` from the registry. A line that warns against it (contains "never" or "not on npm") is allowed. The failure lists file:line. Write the rule as one exported-free pure function in the test file, and pair it with strings it must flag and strings it must pass (`npm link`, `never npx flow-tower`, `npm install in your flow-tower folder`, `git pull && npm install`).

Files: integrations/hub/github-actions.yml, tests/npm-name.test.ts+
