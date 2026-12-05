# 480-44: a citation whose repo prefix is wrong

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): check-grounded.mjs sends a span whose first segment is not a repo name to the unprefixed branch, which ignores it when it has no line. `wrong-repo/src/app.ts`, where `src/app.ts` exists in a real repo, is a citation with a wrong prefix, and it escapes the check. Spans of generic paths in prose (no repo has the rest of the path) must stay ignored.

Read examples/devops-studio/scripts/check-grounded.mjs (`judge`, the unprefixed branch, `readCited`) and tests/devops-studio-grounded.test.ts.

1. In the unprefixed branch, after today's checks and when no reason was set: if the span has at least two segments and the path without its first segment is a file in exactly one repo (same `readCited(r, rest, true)` test), the reason is `unknown repo prefix "<first segment>": did you mean <repo>/<rest>?`. Nothing else changes.

Tests (append):
- grounded: with a test repo `api` holding `src/a.js`, `` `wrong/src/a.js` `` in a findings entry is in `missing` with "unknown repo prefix"; `` `docs/nothing.md` `` stays ignored.

Files: examples/devops-studio/scripts/check-grounded.mjs, tests/devops-studio-grounded.test.ts
