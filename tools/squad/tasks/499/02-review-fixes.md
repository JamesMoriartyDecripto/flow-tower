# 499-02: one citation parser, listed lines only, one read per file, usage line

Rules: English only; edit only Files; preserve existing work; change only what this task names and append the new cases; never rewrite or empty the test file. Each new `it` with { timeout: 20000 } as its second argument. Verify: run tests/devops-studio-quotes.test.ts and tests/devops-studio-grounded.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#499 review and security passes) in examples/devops-studio/scripts/check-grounded.mjs:
- the citation regex `/^([^/:@\s]+)\/([^:@\s]+?)(?::(\d+(?:[-,]\d+)*))?(?:@([0-9a-f]{7,40}))?$/` is written twice, at line 114 (in `judge`) and line 199 (in the quote loop);
- line 204-206: `const nums = m[3].split(/[-,]/).map(Number);` then `text.slice(Math.min(...nums) - 1, Math.max(...nums))` checks a comma list such as `path:2,4` against lines 2 to 4, so a quote may sit on line 3, which the citation does not name;
- line 205: every distinct quote calls `readCited` again, so N quotes on one file read it N times (a `git show` each);
- line 241: the usage line `usage: check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--drafts dir] [--json]` does not name `--quotes`.

1. Define the citation regex once as a module constant (name it `CITE`) and use it in both places.
2. The quote is checked against exactly the listed lines: for each comma part, `a` or `a-b`, take those lines in order and join the parts with a space; `2,4` uses lines 2 and 4 only, `2-3` lines 2 and 3.
3. Read each cited file once per run for quote checks: cache the text by repo name, path and commit (the `@<commit>` one when given).
4. The usage line becomes `usage: check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--drafts dir] [--quotes] [--json]`.
5. Append to tests/devops-studio-quotes.test.ts: with `src/a.js` from the existing fixture, `` `api/src/a.js:1,3` quote `if (!ok) return res.status(200)` `` verifies (line 3), and `` `api/src/a.js:1,3` quote `const ok = await db.ping();` `` gives `quote not on the cited lines` (that text is on line 2, which is not listed).

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-quotes.test.ts
