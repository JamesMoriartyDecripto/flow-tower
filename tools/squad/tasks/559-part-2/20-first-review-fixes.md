# 559-20: what the first review of part 2 found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/pack.mjs (from line 120), tools/squad/pack-context.mjs, tests/squad-pack.test.ts.
Start editing after reading those: they are all you need.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. pack.mjs, the fit over `--max-kb` when the head and the diff fit: the printed task never passes the limit, and the work is linear in the number of files. Reserve the size of the section with no file and every name in the `Left out to fit --max-kb:` line. When even that does not fit, print the head and the whole diff with no `## Files` section. Else go through the files once in order and take each one whose own block, measured once, still fits in what is left. The stderr warning is printed in both cases.
2. pack.mjs, `contextFile`: the read is inside the `try`, so a file that disappears between the check and the read is skipped like a link. No test: git reads the same file first.
3. The narration comments go, with no change to the code under them: above `contextFile` and `contextPaths` in pack.mjs, above `SPECIFIER` and `candidates` in pack-context.mjs. Rename `SPECIFIER` to `RELATIVE_IMPORT`.

Tests:
- tests/squad-pack.test.ts, the case `keeps the whole diff when the head and diff fit --max-kb alone, and leaves the files out`: it also checks that the output has no `## Files` and is not over the limit.

Skills: tests
Files: tools/squad/pack.mjs, tools/squad/pack-context.mjs, tests/squad-pack.test.ts
