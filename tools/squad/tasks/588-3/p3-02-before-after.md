# 588 p3-02: the jobs before a change beside those after it

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/app/trace/towerFigures.ts, src/app/trace/normal.ts (the private `judge`, `MIN_EARLIER`, `UsualWord`), tests/trace-tower-figures.test.ts.
Reuse: `towerFigures`; the limits 0.67 and 1.5 and the minimum of 3 jobs of normal.ts, exported from there, not copied.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): after a change to a tower or to its code, the jobs that ran since have to be compared with the ones before.

1. src/app/trace/towerFigures.ts: `beforeAfter(jobs: TraceJob[], since: number): BeforeAfter`:
   - `before`: the jobs whose last end is before `since`; `after`: those whose first start is at or after it; `across`: how many ran over that moment and are in neither. Both sides are `TowerFigures`;
   - `rows`: for the figures of `usual` (duration, cost, runs, finished) `{ name, before, after, word }`, with `word` `less`, `more`, `about the same` by the limits of normal.ts, or undefined when a side has fewer than 3 jobs with that figure;
   - `nodes`: for each node on either side `{ node, agent, before, after }` with runs, share finished, median cost of a run, `medianMs` and share of failed tool calls; a side without the node is undefined;
   - `advice`: `gone` (only before), `new` (only after), `still` (both), by node key and kind.
   `word` never says better or worse: the reader decides.
2. Append to tests/trace-tower-figures.test.ts: three jobs on each side; two on one side give no word; a job across the moment; a node that disappears; advice gone, new and still; the zero that a ratio cannot divide.

Files: src/app/trace/towerFigures.ts, src/app/trace/normal.ts, tests/trace-tower-figures.test.ts
