# 480-42: a MongoDB password is a placeholder only when the whole value is one

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): detect-code.mjs `PLACEHOLDER` (`/\$\{|<|\$|\*\*\*|password/i`) is tested anywhere in the password of a `mongodb://user:pass@host` URI. A generated password often holds a `$` or a `<`, and one that contains the word "password" is still real, so a hardcoded URI with a real password is not recorded as `credentials` nor as a `mongo-uri` hardcoded entry.

Read examples/devops-studio/scripts/detect-code.mjs (PLACEHOLDER and the uri block) and tests/devops-studio-code.test.ts ("treats placeholders as no credentials").

1. The password is a placeholder only when the whole value is one: a single variable (`${NAME}`, `${NAME:-x}`, `$NAME`, `%NAME%`, `{{ name }}`), a single angle-bracket token (`<password>`, `<db_password>`), only asterisks or `x`s (3 or more), or one of the words `password`, `pass`, `pwd`, `secret`, `changeme`, `example` (case-insensitive). Anchor the pattern to the whole value.
2. Nothing else changes; the existing placeholder test keeps passing.

Tests (append):
- `mongodb://app:Xy7$k2Lq@db/app` has `credentials: true` and gives a `mongo-uri` hardcoded entry outside tests.
- `mongodb://app:<password>@db/app`, `mongodb://app:changeme@db/app` and `mongodb://app:$DB_PASS@db/app` have `credentials: false`.

Files: examples/devops-studio/scripts/detect-code.mjs, tests/devops-studio-code.test.ts
