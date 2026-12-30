# 559 part 7, 01: a finding the squad must not fix is left for a person

Rules: English only; edit only the files named below; plain JavaScript in tools/squad, TypeScript strict in tests; no new comment, and shorten or remove a comment that is no longer true.
Read tools/squad/runner-quality.mjs, tools/squad/runner-core.mjs lines 1-20, 136-150, 170-200 and 285-327, tools/squad/runner-judge.mjs (`fixPaths`, `fixTasks`), tools/squad/runner-rules.mjs lines 1-40, tests/squad-runner-fix-scope.test.ts, tests/squad-runner-core.test.ts lines 1-110, 255-275 and 362-378, tests/squad-runner-recover.test.ts lines 365-430, tests/squad-runner-contracts.test.ts lines 45-70.
Reuse: `SENSITIVE`, `controlEntry`, `fixPaths`, `decisionsFor`, `state.open`.
The code and tests of points 1 to 9 are already in the working tree: check them, and add what is missing (the last sentence of point 1 and its test).
Verify: `run typecheck`, then `run test` on each test file below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#559): one kept finding on a sensitive area stops the whole issue, so the other findings are not fixed and no pull request opens.

1. runner-quality.mjs, in each round, after the judge: a kept finding is **for a person** when
   - its own words (file, what, why, fix, the judge's reason, its supporting files) match `SENSITIVE`, or one of its own fix paths is a `controlEntry`; or
   - the fix rounds are used up, its role is security and its severity is not clearly medium or low (the test that stops the issue today).
   It is judged alone: another finding's words or files never count. It does not stop the issue. It goes into `state.open` with `person: true`, once for the same file and what, its decision is recorded as `postponed`, and the run is saved. An entry already in `state.open` without `person` (kept after the last round, then raised again after a verifier HOLD) gets `person: true`, and counts as new for the comment of point 2.
2. Those new to `state.open` in this round are posted in one comment on the issue: `Left for a person, the squad does not fix these:` and then one line for each, like the lines of the dropped findings.
3. The round goes on with the other kept findings exactly as today. With none left, the quality rounds end, as when nothing is kept. No file of a finding for a person may enter the `Files:` line of a fix task because of that finding.
4. The reviewers are not told about these findings: `quality` gets the same brief as today. If one is raised again it is only put aside again.
5. A verifier HOLD that names a sensitive area or a control file still stops the issue, with the same text.
6. runner-core.mjs, the draft PR body: findings with `person: true` come right after `Refs #n`, under `For a person before the merge:`, one `- [ ] ` line each with id, file and what. The section for the other open findings stays where it is and does not repeat them. Without any, the body is the one of today, byte for byte.
7. runner-core.mjs, the closing comment: with at least one of them, `NOT READY: <k> finding(s) left for a person, listed first in the pull request` comes on its own line after the `Draft PR:` line, before the text of the gate. Without any, the comment is the one of today.
8. Tests. The cases in the three runner test files that expect `fail:sensitive area in a fix round` or `fail:findings still open after` for a review finding now expect `pr`, no fix task for that finding, the body section and the NOT READY line. The cases about a verifier HOLD do not change. New cases: two kept findings, one sensitive and one not: only the second is in the fix task, and its `Files:` line lacks the first one's file; the same sensitive finding raised in two rounds is listed once and posted once; a last review with no findings still gives NOT READY; a high security finding after the last round reaches the draft; a finding already open as low that comes back as high after a verifier HOLD is moved to the section for a person, posted, and gives NOT READY.
9. squad-runner-contracts.test.ts: the title of the case about the finish report names lead-judge, which it no longer checks. Correct the title.

Files: tools/squad/runner-quality.mjs, tools/squad/runner-core.mjs, tests/squad-runner-fix-scope.test.ts, tests/squad-runner-core.test.ts, tests/squad-runner-recover.test.ts (optional), tests/squad-runner-contracts.test.ts
