# 499-01: check-grounded verifies quoted lines, and --quotes requires one per finding

Rules: English only; edit only Files; preserve existing work; do not change existing behaviour when no quote and no `--quotes` is given, so every existing test keeps passing; plain functions, comments say why. JavaScript ESM in the script, TypeScript under vitest in the test, no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file and tests/devops-studio-grounded.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#499): examples/devops-studio/scripts/check-grounded.mjs proves a cited file and line exist at the reviewed commit, not that the line says what the finding claims; an expert that guesses a line inside the file passes. tools/squad/gate.mjs (read its comments near lines 51-62) solves the same problem for reviewers by checking a quote. The format here: a citation span with a line, followed on the same line by the word `quote` and a second code span holding the exact text of the cited line or lines, for example:
`` `api/src/a.js:2` quote `const ok = await db.ping()` ``

Read examples/devops-studio/scripts/check-grounded.mjs (the `scan`, `judge`, `readCited` functions and the Findings entry loop), examples/devops-studio/scripts/check-grounded.d.mts and tests/devops-studio-grounded.test.ts (style and the git fixture only: do not edit it).

1. Parse quotes: a citation span (not `(new)` or `(changed)`) followed by optional spaces, the word `quote`, optional spaces and a code span is a quoted citation; the second span is the quote. A quote span is never judged as a citation itself.
2. Verify each quote against the cited lines at the reviewed commit (reuse `readCited`; for `@<commit>` citations, that commit): take the lines from the smallest to the largest cited line number, join them with a space, collapse every run of whitespace to one space and trim, on both the file text and the quote; the quote must be a substring. Problems go in `missing` with the citation as `cite` and reason `quote not on the cited lines`; a quote shorter than 12 characters after collapsing gets reason `quote too short`; a quote on a citation without a line gets `quote needs a line`. A citation whose path or line already fails keeps its existing reason only (no second entry).
3. `checkGrounded(reportText, facts, scorecard, drafts, options)` takes a fifth optional argument `{ requireQuotes: boolean }` (default false). With it, a Findings entry counts as cited only when at least one of its citations carries a verified quote; otherwise it goes to `uncited` as today. Without it, entries are judged exactly as now.
4. The result gains `quoted: number`, the count of distinct verified quoted citations. The CLI takes `--quotes` (sets requireQuotes) and prints `quoted: <n>` before the final line. Update check-grounded.d.mts (the fifth parameter and the `quoted` field).
5. New file tests/devops-studio-quotes.test.ts with its own git fixture in a temp folder (`mkdtempSync(join(tmpdir(), 'quotes-'))`): repo `api` with `src/a.js` holding the lines `const first = 1;`, `const ok = await db.ping();`, `if (!ok) return res.status(200).json({});`, committed. Cases:
   - `` `api/src/a.js:2` quote `const ok = await db.ping();` `` resolves: `missing` empty, `quoted` 1;
   - the same quote on line 1: reason `quote not on the cited lines`;
   - extra and different whitespace inside the quote (`const  ok =\tawait db.ping();`) still verifies;
   - a range `api/src/a.js:2-3` with a quote spanning the end of line 2 and the start of line 3 (`db.ping(); if (!ok)`) verifies;
   - `quote `ok`` (short): reason `quote too short`;
   - a quote after `api/src/a.js` (no line): reason `quote needs a line`;
   - the quote span is not judged as a citation: a quote whose text looks like a path (`src/missing.js is loaded here`) on a valid line gives only the quote reason, never a `no repo has this file` entry;
   - a citation to a line past the end with a quote: only `line beyond end of file`;
   - `## Findings` with two entries, one with a verified quote and one with a plain resolving citation: with `{ requireQuotes: true }` only the second is in `uncited`; without the option `uncited` is empty;
   - the CLI with `--quotes` on a findings text whose only entry has no quote exits 1 and prints `uncited:`; with the quote it exits 0 and prints `quoted: 1`.

Files: examples/devops-studio/scripts/check-grounded.mjs, examples/devops-studio/scripts/check-grounded.d.mts, tests/devops-studio-quotes.test.ts +
