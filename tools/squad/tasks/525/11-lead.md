# 525-11: the unattended lead records its decisions

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
Read tools/squad/runner-core.mjs (workIssue, the quality loop), tools/squad/runner-deps.mjs (reportOf, quality, makeDeps), tools/squad/runner-judge.mjs (numberFindings), tools/squad/trace.mjs, tests/squad-runner-core.test.ts and tests/squad-runner-deps.test.ts (their fake dependencies).
Verify: `run typecheck`, then `run test` on tests/squad-runner-core.test.ts, tests/squad-runner-deps.test.ts and tests/squad-runner-contracts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the lead judge already decides each finding with a reason, but the reason only reaches GitHub.

1. tools/squad/runner-deps.mjs: `quality` also returns `runs: { reviewer, security }`, the run ids read from the footer line of the two answers it kept (the text after ' · run ' up to the next ' · '), null when the footer names none. A new dependency `async decide(path, issue, decisions)` writes one event of kind 'decision' per item { finding, outcome, reason, commit } through openTrace, with the project of `path`, and closes it; with tracing off it does nothing; it never throws.
2. tools/squad/runner-core.mjs: map each numbered finding to its recorded id: `<run id of its role>.<its place in that role's verdict, from 1>`, the ids run.mjs writes. A finding with no run id gets no decision. Then record, with the judge's reason:
   - dropped by the judge: 'dropped', as soon as it is judged;
   - kept and its fix step went green: 'fixed', with the HEAD commit of the worktree after that step;
   - still open after the last fix round: 'postponed'.
   An issue that stops in between leaves the finding without an outcome.
3. Append to the two test files: a round that drops one finding and fixes another calls `decide` with the right ids, outcomes, reasons and commit; the last round leaves 'postponed'; a red fix step leaves no 'fixed'; `quality` reads the ids from the footers and gives null for a footer without one. Existing fakes get `decide` only where the types need it.

4. Continuation: items 1 to 3 are in the working tree, uncommitted, and right. Keep them. Two things are missing:
   - tests/squad-runner-fix-scope.test.ts has its own fake dependencies (around line 46) without `decide`: 21 of its cases end as 'failed'. Add `decide: async () => {}` there. No assertion changes.
   - runner-core.mjs records 'fixed' for every kept finding, but fixTask leaves out the ones whose file is outside the repository, so those were never given to the coder. Record 'fixed' only for a kept finding that fixPaths([finding]) gives a path for; the others get no decision. Append a case to tests/squad-runner-core.test.ts: of two kept findings, one in src/ and one at ../outside.ts, only the first is 'fixed'.
   In the two comments added to runner-deps.mjs drop the bare issue number and keep only what the exported behaviour needs.

Files: tools/squad/runner-deps.mjs, tools/squad/runner-core.mjs, tests/squad-runner-core.test.ts, tests/squad-runner-deps.test.ts, tests/squad-runner-contracts.test.ts (optional), tests/squad-runner-fix-scope.test.ts
