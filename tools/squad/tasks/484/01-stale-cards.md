# 484-01: stale-cards.mjs lists cards whose sources are old at the run date

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#484): DevOps Studio's agents run on models whose knowledge stops months before the run. The decision cards are their only fresh memory: each source line ends with `(read YYYY-MM-DD)`. Nothing tells the lead when a card has grown old by the time of a run, so an old price, plan or tool status would be advised as current.

Read examples/devops-studio/cards/README.md (the card format), one card such as examples/devops-studio/cards/RUN-WHERE.md (its `## Sources`), and an existing script with a CLI and a sibling .d.mts, such as examples/devops-studio/scripts/check-grounded.mjs / check-grounded.d.mts.

1. New `examples/devops-studio/scripts/stale-cards.mjs` exporting `staleCards(dir, today, days)`: for each `*.md` in `dir` except `README.md`, collect every `(read YYYY-MM-DD)` date (a real date; text such as `(read release notes)` or `(read YYYY-MM-DD)` is not one). Return `{ today, days, stale, undated }`: `stale` lists `{ card, oldest, ageDays }` for each card whose oldest date is more than `days` days before `today`, oldest first; `undated` lists the card files with no date. `today` is a `YYYY-MM-DD` string; `card` is the file name without `.md`.
2. CLI: `node stale-cards.mjs [--cards <dir>] [--today YYYY-MM-DD] [--days N]`, defaults: the `cards` folder next to the script's folder (`../cards` from scripts/), today's date in UTC, 90. Print the result as JSON; exit 0 (it is information for the lead, not a gate). A malformed `--today` or `--days` prints a usage line and exits 1.
3. `stale-cards.d.mts` declaring the export.

Tests (new file tests/devops-studio-freshness.test.ts):
- a temp dir with `A.md` (sources read 2026-01-10 and 2026-12-01), `B.md` (read 2026-11-20), `C.md` (no date, only `(read release notes)`) and `README.md`: `staleCards(dir, '2026-12-05', 90)` gives `stale` `[{ card: 'A', oldest: '2026-01-10', ageDays: 329 }]` and `undated` `['C']`;
- with `days` 400 nothing is stale;
- (this test may read the real cards folder, an exception to the rule above) the real cards folder (`examples/devops-studio/cards`) with `today` `'2026-12-05'` and 90 days has no stale and no undated card.

Files: examples/devops-studio/scripts/stale-cards.mjs, examples/devops-studio/scripts/stale-cards.d.mts, tests/devops-studio-freshness.test.ts
