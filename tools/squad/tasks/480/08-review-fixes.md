# 480-08: review fixes, a missing checklist column fails loudly

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/checks.mjs (parseChecklist, col), examples/devops-studio/scripts/platform-signals.mjs, tests/devops-studio-checks.test.ts.

Two review findings.
1. checks.mjs parseChecklist: when a checks table header lacks a required column (Id, Check, Level, Tier, Owner), throw an Error naming the missing column, instead of reading undefined and turning the tier into NaN. A Tier cell that is not 0-3 also throws, naming the check id.
2. platform-signals.mjs: move the TOPO-EDGE proxy entry that sits at the end of PLATFORM_SIGNALS next to the other TOPO-EDGE proxy entry; change nothing else.
Tests (append to tests/devops-studio-checks.test.ts): a checklist table without the Tier column throws an error that names Tier; a row with Tier 7 throws naming its id; the real checklist still parses to 42 checks.

Files: examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/platform-signals.mjs, tests/devops-studio-checks.test.ts
