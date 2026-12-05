# 480-43: citations with a line to no repo, PR refs checked out by number

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): the PR review of #479 found two more gaps:
- check-grounded.mjs ignores a code span whose path resolves in no repo, or in two or more, even when it carries a line (`typo-repo/src/app.ts:12`, `src/app.ts:12` present in two repos). A span with a line is certainly a citation, so a typo or an ambiguous path escapes the check.
- detect-ci.mjs `untrustedCheckout` recognises a PR head only by names such as `head_sha` or `pull_request.head`; `ref: refs/pull/${{ github.event.pull_request.number }}/merge` (or `/head`) also checks out the fork's code under a privileged trigger.

Read examples/devops-studio/scripts/check-grounded.mjs (`judge`, the unprefixed-path branch) and detect-ci.mjs (`untrustedCheckout`, `HEAD`), with tests/devops-studio-grounded.test.ts and tests/devops-studio-ci.test.ts.

1. check-grounded: in the unprefixed branch, when the span has a line (`p[2]` set) and no reason was found, the reason is `no repo has this file` (zero hits and no draft) or `in several repos: add the prefix (<names>)` (two or more hits). Spans without a line keep today's behaviour.
2. detect-ci `HEAD`: also match `refs/pull/` and `github.event.pull_request.number` / `github.event.number`.

Tests (append):
- grounded: `` `nope/src/x.js:3` `` in a findings entry is in `missing` with "no repo has this file"; `` `src/a.js:1` `` when two test repos both have `src/a.js` is in `missing` with "in several repos".
- ci: `on: pull_request_target` with an `actions/checkout` step whose `ref: refs/pull/${{ github.event.pull_request.number }}/merge` has a non-null `untrustedCheckout`.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/detect-ci.mjs, tests/devops-studio-grounded.test.ts, tests/devops-studio-ci.test.ts
