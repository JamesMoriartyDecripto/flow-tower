# 534 16: are the jobs getting better?

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/normal.ts, src/app/trace/Analysis.tsx, src/app/trace/chartParts.tsx, src/app/trace/charts.css lines 30-110, src/app/trace/words.ts, tests/trace-normal.test.ts lines 1-50.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): one job against the usual value says nothing about the direction of the last jobs.

1. New src/app/trace/trend.ts: `trend(job, jobs)`: the jobs of the same tower and source with runs and an end, in order of start, at most the last 20, this one included wherever it is; for each figure (cost, start to end, runs that finished as a share) the known values with their job, and undefined under 4 jobs. Reuse the filter of normal.ts: export it instead of copying it.
2. New src/app/trace/AnalysisTrend.tsx, `AnalysisTrend({ rows, now, onJob })`: one small chart for each figure, side by side, each with its own axis from 0: a 2px line in var(--dim), a dot of 8px for each job, this job in var(--orange) with its value as a label, the others with a title `<job>: <value>`; a click on a dot opens that job. Under each: the first and last date. No word about better or worse: jobs differ in size. Note: `The last <n> jobs of this tower. They differ in size: compare those that look alike.` TableToggle with all the values.
3. Analysis.tsx: a Fold `Jobs`, hint `this one among the last ones`, after Cost, with its jump button; onJob opens the job with the store's open().
4. Tests in tests/trace-trend.test.ts: 3 and 4 jobs, more than 20, a job with no known cost, another tower left out.

Files: src/app/trace/trend.ts, src/app/trace/normal.ts, src/app/trace/AnalysisTrend.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-trend.test.ts
