# 588 p3-04: the comparison shows its figures, and reads a date as the person means it

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; doc comments only on exports; append to the existing test files, change only the assertions quoted below; invented names in the tests.
Read src/cli/analysis.ts, src/app/trace/towerFigures.ts, src/app/trace/normal.ts, tests/analysis-cli.test.ts, tests/trace-tower-figures.test.ts.
Reuse: `usd`, `duration`, `percent`, `countOf`, `shown`, `READ`, all already in src/cli/analysis.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the command was tried on eight invented jobs. With few jobs it hides the figures it has; the comparison of a node leaves out its cost; a date without a time means midnight in UTC and not on the person's clock; some lines are noise.

1. src/cli/analysis.ts, `figureText`: without a word the row still shows its figures: `Cost: before $1.15, after $0.25, too few jobs to compare`. A side with no known value reads `unknown`, as now.
2. `sideText`: after the finished share comes the median cost of a run, `median cost $0.55`, left out when `medianCost` is undefined.
3. `nodeText`: `N of M calls failed` only when `tools` is above 0; the objections only when `raised` is above 0, as `objections: 3 kept, 1 dropped`, with `, 2 undecided` when some are. An unknown part of the cost keeps its `+`.
4. `usualText`: `Runs 4`, not `Runs 4 runs`; the same in the rows of the comparison.
5. `sinceOf`: a date alone (`YYYY-MM-DD`) is midnight on the local clock; a date with a time stays as `Date.parse` reads it. An impossible date such as `2026-02-31` is refused with the message of today.
6. With `--since`, when the jobs read reach the limit of `--last` and one side has fewer than 3 jobs, one more line under the comparison: `Only the last <n> jobs were read: pass a higher --last to compare more.`
7. Remove the doc comments on the private functions `recentBySource` (src/cli/analysis.ts) and `countsOf` (src/app/trace/towerFigures.ts); rename them if the name alone is not clear. In src/app/trace/normal.ts `LOW_RATIO` and `HIGH_RATIO` lose their `export`: no other file uses them.
8. tests/analysis-cli.test.ts: the assertion `'Start to end: too few jobs to compare'` becomes the new line; append cases for items 2, 3, 5 (run the command with `TZ=America/New_York` and a job that starts at 02:00 UTC of that day: it is before the date) and 6.

Files: src/cli/analysis.ts, src/app/trace/towerFigures.ts, src/app/trace/normal.ts, tests/analysis-cli.test.ts, tests/trace-tower-figures.test.ts (optional)
