# 559-22: a cut reviewer answer is asked again, and commits carry a conventional title

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-deps.mjs, tests/squad-runner-deps.test.ts, tests/squad-runner-core.test.ts (lines 335 to 370). In tools/squad/runner-core.mjs read only `prTitle` and its use in `workIssue`.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-deps.mjs, `quality`: the reviewer gets the same second pass security has: when its answer has no verdict, `reviewPass` runs once more with the main checkout's `models.reviewer`. Write the rule once for both roles (one small function that runs a role and returns its text and verdict, or an error), and delete the security-only copy. The order stays reviewer, then security. The text kept in `<n>-review.out` and used for the run id is the one of the last pass. A failed pack still returns its error at once. Two answers with no verdict still give `no verdict from reviewer`.
2. The titles follow Conventional Commits. Add `workTitle(issue)` in runner-rules.mjs, a pure function: the issue title, scrubbed, on one line, control characters replaced by spaces, trimmed. A title that already starts with a type (feat, fix, docs, test, refactor, perf, chore, build, ci, with an optional scope and `!`, then `: `) is kept as it is; any other gets `fix: ` in front when `issue.labels` has one named `bug`, else `feat: `.
   `prTitle` in runner-core.mjs becomes that title cut to its limit of 70 with the ` (#n)` suffix, and no longer adds `squad: `. `steps` in runner-deps.mjs passes `workTitle(issue)`, cut to 60 characters, as the last argument of steps.sh in place of `squad #<n>`. `issue.labels` can be absent.

Tests, in tests/squad-runner-resume.test.ts (new file, fakes as in tests/squad-runner-deps.test.ts):
- the first reviewer answer has no verdict, the second approves: `ok` is true, reviewer ran twice, the second time on the main checkout's reviewer model, and `<n>-review.out` holds the second answer.
- two reviewer answers with no verdict: `ok` is false and the error names the reviewer; it ran exactly twice.
- the title steps.sh gets: `feat(cli): add x` is kept; `Add x` gives `feat: Add x`; with the label `bug`, `fix: Add x`; a line break in the title never reaches it.
In tests/squad-runner-core.test.ts only the cases that expect the `squad: ` prefix change, to the new title.

Skills: tests
Files: tools/squad/runner-deps.mjs, tools/squad/runner-core.mjs, tools/squad/runner-rules.mjs, tests/squad-runner-resume.test.ts+, tests/squad-runner-core.test.ts, tests/squad-runner-deps.test.ts (optional)
