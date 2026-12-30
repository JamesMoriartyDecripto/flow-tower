# 559 part 7, 03: the kept review findings

Rules: English only; edit only the files named below; plain JavaScript in tools/squad, TypeScript strict in tests; no new comment.
Read tools/squad/gate.mjs lines 92-112, tools/squad/runner-core.mjs lines 1-16 and 138-156, tools/squad/runner-quality.mjs lines 1-10 and 58-90, tools/squad/runner-rules.mjs lines 38-50, tests/squad-gate.test.ts (the cases of `untickedForPerson`), tests/squad-runner-fix-scope.test.ts.
Verify: `run typecheck`, then `run test` on each test file below; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. gate.mjs, `untickedForPerson`: count the unticked lines under every line equal to the heading, not only under the first. A second heading placed before the real list, with other text after it, must not hide the list. Test it.
2. `oneLine` moves from runner-core.mjs to runner-rules.mjs, exported, and `leftComment` in runner-quality.mjs uses it for each line, so the comment on the issue and the pull request show the same line. Test: a `what` with a line break gives one line in the comment.
3. tests/squad-runner-fix-scope.test.ts is over 400 lines. Move the cases about findings left for a person, as they are, to a new file tests/squad-runner-person.test.ts, with the few helpers they need. No case is lost or changed.

Files: tools/squad/gate.mjs, tools/squad/runner-core.mjs, tools/squad/runner-quality.mjs, tools/squad/runner-rules.mjs, tests/squad-gate.test.ts, tests/squad-runner-fix-scope.test.ts, tests/squad-runner-person.test.ts+
