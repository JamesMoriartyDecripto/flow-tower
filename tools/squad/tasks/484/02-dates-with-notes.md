# 484-02: stale-cards.mjs reads dates followed by notes and rejects bad input

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#484 review): `examples/devops-studio/scripts/stale-cards.mjs` counts only `(read YYYY-MM-DD)` with `)` right after the date, but cards also write `(read 2026-12-04; hhs.gov refused automated reads)` (examples/devops-studio/cards/SEC-BASELINES.md). A note after the date hides that source, so an old one could be missed. Bad input also passes silently: a flag with no value falls back to the default, and an invalid `today` passed to the export makes every card fresh.

Read examples/devops-studio/scripts/stale-cards.mjs and tests/devops-studio-freshness.test.ts.

1. A read date counts when `(read YYYY-MM-DD` is followed by `)`, `;` or `,` (a note may follow). `(read release notes)` and `(read YYYY-MM-DD)` still are not dates.
2. `staleCards` throws an Error naming the value when `today` is not a real YYYY-MM-DD date, or `days` is not a non-negative integer.
3. CLI: an option (`--today`, `--days`, `--cards`) given with no value, or followed by another `--` option, prints the usage line and exits 1, like a malformed value.

Tests, added to tests/devops-studio-freshness.test.ts:
- a card whose only date is `(read 2026-01-10; secondary source)` is stale at `2026-12-05` with 90 days, `oldest` `2026-01-10`;
- `staleCards(dir, '2026-13-01', 90)` and `staleCards(dir, '2026-12-05', -1)` throw;
- the CLI run with `--today` as the last argument exits 1 (spawn it with `process.execPath`, explicit `{ timeout }`).

Files: examples/devops-studio/scripts/stale-cards.mjs, tests/devops-studio-freshness.test.ts
