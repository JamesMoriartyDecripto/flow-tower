# 525-view 01b: the events of a job, in phases

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts and src/core/trace-run.ts only.
Verify: `run typecheck`, `run test` on tests/trace-job.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/core/trace-job.ts exports `buildJob(key: { source: string; project: string | null; job: string | null }, runs: TraceRunRow[], events: TraceEventRow[]): TraceJob`. Pure, never throws.
   - One event per run through runEvent, and one through plainEvent per row with no run. A row whose run is missing is skipped.
   - A decision row also sets outcome, reason and commit (data.reason, data.commit, status as outcome) on the finding its name gives; the latest wins.
   - `laterEvent` of a finding: the first run that starts at or after the end of the finding's own run and edited the same file. Same file: equal once a trailing `:line` is cut, or one of the two ends with `/` followed by the other (`run.mjs` and `tools/squad/run.mjs`).
   - Phases, over events sorted by start then id: a run is review work when it has a verdict or findings, or its agent is reviewer, security, verifier or tester; plan work when its agent is triage, architect or researcher and no other work came before; a run of any other agent, a check or a commit is work. Every other event stays in the phase that is open. Names: Plan, Build, then Review 1, Fix 1, Review 2, Fix 2 and so on; work before any review is Build; events before anything else are Plan. No empty phase. `phase` is the index.
   - `id` is `project #job` with what is known, else the source. `title`: data.title of the first row of kind issue, else the name of the first commit row without `, step … (#n)` at its end.
2. tests/trace-job.test.ts: each rule with small rows, among them a decision that arrives twice, two reviews in a row in one phase, a review, a fix and a review, `srun.mjs` against `run.mjs` (not the same file), no rows at all (zero phases).

Files: src/core/trace-job.ts+, tests/trace-job.test.ts+
