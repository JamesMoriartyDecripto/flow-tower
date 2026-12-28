# 559-07: the new plan tests the premise, and the verifier shows its evidence

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs (`remainingPart`, `verify`), tests/squad-runner-recover.test.ts, tests/squad-runner-contracts.test.ts.
Reuse: the two prompts exist; this step adds sentences to them.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Two rules the squad lacked (#559). A step red twice was tried twice on one idea, so a new plan on the same idea fails again. A PASS with only a reason cannot be told from a guess.

1. `remainingPart`: after the failure, ask the architect to find the one thing both runs took for granted, check it against the code and the failure, and plan on what the failure shows. When the step needed a file its list did not name, the new plan names it.
2. The verifier prompt: after the verdict line, one line for each criterion with its evidence, which is a check it ran with the result, or the `file:line` that shows it. A criterion with no evidence is a HOLD that names it. The verdict stays alone on the first line, and the sentences the contracts tests read stay.

Tests, in tests/squad-runner-recover.test.ts: the second architect prompt asks for what both runs took for granted, and the first one does not. In tests/squad-runner-contracts.test.ts: the verifier prompt asks for evidence for each criterion and says that a criterion without it is a HOLD.

Skills: tests
Files: tools/squad/runner-core.mjs, tests/squad-runner-recover.test.ts, tests/squad-runner-contracts.test.ts
