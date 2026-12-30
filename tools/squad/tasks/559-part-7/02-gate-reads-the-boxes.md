# 559 part 7, 02: the gate waits for the boxes of a person

Rules: English only; edit only the files named below; plain JavaScript in tools/squad, TypeScript strict in tests; no new comment.
Read tools/squad/gate.mjs lines 26-50, 95-150 and 215-250, tools/squad/runner-core.mjs lines 1-20, 138-156 and 300-325, tests/squad-gate.test.ts lines 1-30 and one case of `readiness`, tests/squad-runner-fix-scope.test.ts (every `NOT READY` and `For a person`), tests/squad-runner-core.test.ts and tests/squad-runner-recover.test.ts (the same words).
The code and tests of points 1 to 5 are already in the working tree: check them, then do point 6.
Verify: `run typecheck`, then `run test` on each test file below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#559): NOT READY for a finding left to a person is only a line in a comment. The last review may not name that finding again, so a gate run by hand could answer READY.

1. gate.mjs: export `PERSON_HEADING`, the text `For a person before the merge:`, and a pure function `untickedForPerson(body)`: the number of `- [ ]` lines under that heading. The section starts at a line equal to the heading and ends at the first line that is neither blank nor starts with `- [`. Lines may end with a carriage return (GitHub writes them after an edit in the browser). A missing body gives 0.
2. gate.mjs, `readiness`: with `facts.pr.body` holding unticked lines, the reason is `<n> finding(s) left for a person, not ticked in the pull request`. The command line asks `gh pr view` for `body` too and passes it on.
3. runner-core.mjs: `prBody` uses `PERSON_HEADING`. The text of each line in that section is on one line: line breaks in `what` and `file` become spaces. The comment above `prBody` goes.
4. runner-core.mjs, the closing comment: the NOT READY line of step 01 goes, since the text of the gate now says it. The comment is again `Draft PR: <url>`, a blank line, the text of the gate.
5. Tests. squad-gate.test.ts: one unticked and one ticked line give the reason with 1; all ticked gives READY; a body with carriage returns; a `- [ ]` line in another section does not count; no body gives READY. The runner cases that expect the NOT READY line now check the section in the body instead; the case about a last review with no findings checks that the finding is still in the body. One case: a finding whose `what` holds a line break followed by `Plan:` stays one line, and `untickedForPerson` of that body counts it and the finding after it.
6. The fake `gh` of the PR tests answers only the old field list, so every case went red. In squad-prs-e2e.test.ts line 156, tests/helpers/squad-prs-fixture.ts line 90 and squad-prs-hostile.test.ts lines 48, 80, 113 and 170, the key `pr view 7 --json mergeable,isDraft,headRefOid` becomes `pr view 7 --json mergeable,isDraft,headRefOid,body`. No other change there; run both test files. In gate.mjs, remove the comment above `untickedForPerson`.

Files: tools/squad/gate.mjs, tools/squad/runner-core.mjs, tests/squad-gate.test.ts, tests/squad-runner-fix-scope.test.ts, tests/squad-runner-core.test.ts (optional), tests/squad-runner-recover.test.ts (optional), tests/squad-prs-e2e.test.ts, tests/squad-prs-hostile.test.ts, tests/helpers/squad-prs-fixture.ts
