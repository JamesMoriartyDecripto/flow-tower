# 559-16: the runner's reviewers see the whole change and the earlier drops

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-quality.mjs, tools/squad/runner-deps.mjs, tools/squad/runner-judge.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-core.mjs, tests/squad-runner-deps.test.ts, tests/squad-runner-recover.test.ts.
Reuse: `droppedList` from runner-judge.mjs (step 15), `freshTask` in runner-deps.mjs, `--context` of pack.mjs (step 14), `ctx.evidence`.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-quality.mjs, `qualityRounds`:
   - an item of `state.dropped` also carries `what`, the finding's text.
   - it calls `deps.quality(path, issue, brief)`. `brief` is `evidence`, and when `state.dropped` is not empty also `droppedList(state.dropped)` and the line `Raise one of them again only with evidence the earlier one did not have, and say in why what is new.`
   - it gives the judge `state.dropped` as it was before this round's own drops are added.
2. runner-deps.mjs, `quality(path, issue, brief)` and `reviewPass`: the brief is written once per `quality` call with `freshTask` and given to pack.mjs with `--brief <file>`; pack.mjs also gets `--base origin/main`, `--context` and `--max-kb 200`. The base is given so that the worktree's squad.json, which the coder may edit, does not choose it.
3. Three comments go, with no other change to the lines they describe: the one above `redOf` in runner-deps.mjs, the one above `optionalOnly` in runner-recover.mjs, and the narration above `qualityRounds` in runner-quality.mjs. Where a name needs it to stay clear, rename.

Tests:
- in tests/squad-runner-recover.test.ts or tests/squad-runner-steps.test.ts, whichever already drives `workIssue` through review rounds, with the fakes it already has: a finding dropped in round 1 is in the brief of round 2 and in the judge's second prompt with its reason; the brief of round 1 has no such list; the judge's prompt of a round does not list that round's own drops as earlier ones.
- appended to tests/squad-runner-deps.test.ts: the pack call has `--context`, `--base origin/main` and `--brief` with a file that holds the given text, for both roles.

Skills: tests
Files: tools/squad/runner-quality.mjs, tools/squad/runner-deps.mjs, tools/squad/runner-recover.mjs, tests/squad-runner-deps.test.ts, tests/squad-runner-recover.test.ts (optional), tests/squad-runner-steps.test.ts (optional), tests/squad-runner-core.test.ts (optional), tests/squad-runner-contracts.test.ts (optional)
