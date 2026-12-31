# 588 p3-08: many events, and one constant for "few jobs"

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; a comment only on an export; append to the existing test file.
Read src/app/trace/towerFigures.ts (the four `Math.min(...)` and `Math.max(...)`), src/cli/analysis.ts (`FEW_JOBS`), src/app/trace/normal.ts (`MIN_EARLIER`), tests/trace-tower-figures.test.ts.
Reuse: `MIN_EARLIER` from src/app/trace/normal.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588, both reviews): Node refuses a call with about 125,000 arguments. Jobs of 500 events exist, and `--last 500` reads 500 of them: `Math.min(...events)` throws. And the minimum of 3 jobs is written twice.

1. src/app/trace/towerFigures.ts: the first start and the last end of a list of events come from one private function that goes through the list without spreading it; the four places use it. An empty list gives undefined, as now.
2. src/cli/analysis.ts: `FEW_JOBS` goes, `MIN_EARLIER` takes its place.
3. Test: `towerFigures` and `beforeAfter` on one job with 200,000 events give the right `from` and `to` and do not throw.

Files: src/app/trace/towerFigures.ts, src/cli/analysis.ts, tests/trace-tower-figures.test.ts
