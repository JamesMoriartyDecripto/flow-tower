# 588 p3-08: many events, and one constant for "few jobs"

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; a comment only on an export; append to the existing test files, except the test named in item 4.
Read `git diff` first: a first run of this step did items 2 and 3, keep that work. Then src/app/trace/nodeRows.ts (`nodeRows`), src/app/trace/stats.ts (`span`), src/app/trace/towerFigures.ts, tests/trace-tower-figures.test.ts.
Reuse: `span`, `MIN_EARLIER`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line. Never run the whole suite with a test that takes over 5 seconds: run the one test file first.
Skills: tests

Why (#588, both reviews): Node refuses a call with about 125,000 arguments, and `--last 500` can read more events than that. The first run fixed the crash, and its test then took 30 minutes: `nodeRows` copies the whole list of a node at each event (`[...(groups.get(key) ?? []), e]`), so its time grows with the square of the events (10,000: 0.1 s; 20,000: 1 s).

1. src/app/trace/nodeRows.ts, `nodeRows`: each event is pushed on the list of its key; no list is copied. Same rows, same order.
2. src/app/trace/stats.ts: a new exported `bounds(events: Timed[]): { start: number; end: number } | undefined`, the loop that the first run wrote as `boundsOf` in towerFigures.ts; `span` uses it, still 0 for no event. src/app/trace/towerFigures.ts imports `bounds`, loses `boundsOf`, and `factsOf` uses `span` again.
3. src/cli/analysis.ts: `MIN_EARLIER` in place of `FEW_JOBS` (done).
4. tests/trace-tower-figures.test.ts, the test with 200,000 events: spread the events over 500 jobs of 400 runs each, on 4 nodes, as a real store has them; `towerFigures` and `beforeAfter` give the right `from` and `to`; it ends within the default time limit of 5 seconds.

Files: src/app/trace/nodeRows.ts, src/app/trace/stats.ts, src/app/trace/towerFigures.ts, src/cli/analysis.ts, tests/trace-tower-figures.test.ts
