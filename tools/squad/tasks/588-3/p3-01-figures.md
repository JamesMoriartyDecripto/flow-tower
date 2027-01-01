# 588 p3-01: the figures of many jobs of one tower

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/app/trace/nodeRows.ts, src/app/trace/judge.ts, src/app/trace/normal.ts (`median`, the private `judge`, `MIN_EARLIER`), src/app/trace/stats.ts, src/app/trace/words.ts, src/app/trace/time.ts, src/app/trace/scope.ts, src/core/trace.ts, tsconfig.lib.json.
Reuse: `nodeRows`, `proposals`, `judge` (judge.ts), `median`, `costOf`, `span`, `withRun`. No rule of Analysis is written a second time.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Analysis shows one job at a time and only in the browser. An agent that has to improve a tower needs the figures of all its recorded jobs. A command (next step) prints them; this step makes the pure part.

1. The command runs this code with Node's type stripping, which needs the file extension. In src/app/trace/ nodeRows.ts, judge.ts, normal.ts, stats.ts, words.ts, time.ts and scope.ts, every import of a value from a relative path gets its `.ts`, as src/core does. Type-only imports may stay.
2. New file src/app/trace/towerFigures.ts, pure, no React and no I/O:
   `towerFigures(jobs: TraceJob[]): TowerFigures`:
   - `jobs`: how many; `from` and `to`: the first start and the last end, undefined with no event;
   - `endings`: how many jobs for each answer of `judge`;
   - `usual`: the median over the jobs of `durationMs`, `cost` (known costs only, undefined when none), `runs`, `finished` (the share of runs that did not fail; jobs without runs left out);
   - `nodes`: one per key of `nodeRows` over all the jobs together, with `node`, `agent`, `models`, `jobs` (in how many it ran), `runs`, `finished`, `cost`, `costUnknown`, `medianMs` (of its runs), `tools`, `failedTools`, `raised`, `kept`, `dropped`, `undecided`; the order of `nodeRows`;
   - `advice`: the `proposals` of each job by itself, joined by node key and kind: `node`, `agent`, `kind`, `look`, `jobs` (in how many jobs); most jobs first.
   Ids of events do not matter here. No text of a prompt, an answer or a title is in the result.
3. New file tests/trace-tower-figures.test.ts: no job; two jobs with the same node; a run without a node; an unknown cost is counted and not read as zero; the same advice in two jobs is one line with `jobs: 2`; the endings.
4. The same test file starts Node on the module by itself (`node -e "await import(...)"` through `spawnSync`, explicit timeout) and expects exit 0: it proves the extensions.

Files: src/app/trace/towerFigures.ts+, src/app/trace/nodeRows.ts, src/app/trace/judge.ts, src/app/trace/normal.ts, src/app/trace/stats.ts, src/app/trace/words.ts, src/app/trace/time.ts, src/app/trace/scope.ts, tests/trace-tower-figures.test.ts+
