# 559-41: the runner talks to GitHub through the REST API

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-gh.mjs, tools/squad/runner.mjs lines 140-200, tests/squad-runner-gh.test.ts.
Reuse: the injected `exec`, `firstLine`, and the fake exec in tests/squad-runner-gh.test.ts.
Verify: `run typecheck`, then `run test` on each test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Why: `gh issue` and `gh pr` use GitHub's GraphQL limit, which other programs of the same account can use up. `gh api repos/...` uses the REST limit, which is counted apart.

1. runner-gh.mjs: every call becomes `gh api` with a `repos/<repo>/...` path, `-X <method>`, and a JSON body on stdin with `--input -` when there is one. No title, body, reason or branch name is ever in the arguments. `makeGh(exec, repo)` keeps the same functions with the same arguments and results, still synchronous:
   - `queue(label)`: `GET issues?labels=<encoded label>&state=open&sort=created&direction=asc&per_page=50`. The REST list also holds pull requests: entries with a `pull_request` key are left out. Each issue keeps the shape callers read today: number, title, body (an empty string when null), labels, createdAt (from `created_at`).
   - a new `issue(n)`: `GET issues/<n>`, the same shape.
   - `claim(n)`: `POST issues/<n>/labels` with `squad:running`, then remove `squad:go` and `squad:failed`, then read the labels back; the result rule is unchanged.
   - removing a label is `DELETE issues/<n>/labels/<encoded name>`. A label that is not on the issue is not an error: only a failure whose stderr says `Label does not exist` is ignored, any other one throws.
   - `comment`: `POST issues/<n>/comments`. `release`, `done` and `fail` as today, with the calls above. `fail` is the comment, then a new exported-on-the-object `markFailed(n)` that does only the label swap.
   - `draftPr`: `POST pulls` with title, head, base, body (read from `bodyFile`) and `draft: true`; it returns `html_url`.
2. A failure throws `gh <METHOD> <path without the query> failed: <first stderr line>`.
3. runner.mjs: `fetchOne` is replaced by `deps.gh.issue(n)`; `ISSUE_FIELDS` goes.
4. The header comment of runner-gh.mjs says why REST, in one sentence.

Tests: the cases of tests/squad-runner-gh.test.ts that assert the old arguments change to the new calls and keep what they protect: oldest first, the read-back of a claim, comment before label, no body text in the arguments, every call names the repo. New cases: a pull request in the list is left out; removing an absent label passes; a 404 with another message throws; `draftPr` sends `draft: true` and the text of the file. Fix the fakes in tests/squad-runner-deps.test.ts, tests/squad-runner-cli.test.ts only if they stop passing.

Skills: tests
Files: tools/squad/runner-gh.mjs, tools/squad/runner.mjs, tests/squad-runner-gh.test.ts, tests/squad-runner-deps.test.ts (optional), tests/squad-runner-cli.test.ts (optional)
