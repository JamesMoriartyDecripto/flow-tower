# 534 24: what the review found

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/runTime.ts lines 40-72, src/app/trace/AnalysisTime.tsx, src/app/trace/dataRows.ts lines 130-170, src/app/trace/tables.css lines 26-75, src/app/trace/time.ts (usd), src/app/trace/words.ts (costText), tests/trace-judge.test.ts, tests/trace-causes.test.ts, tests/trace-data.test.ts, e2e/tower-info.spec.ts lines 118-158. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on each test file below, one at a time; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534, review): some answers can be wrong for jobs that differ from the one we looked at.

1. judge: when the last gate passed and a check that ended after it failed, the answer is `not yet` with the line `The gate passed, but a later check failed.` and both events. A gate that said no reads as now.
2. causes, unfinished runs: one line per agent, not one per agent and outcome: `reviewer: 4 of 6 runs did not finish (2 crashed, 2 gave an empty answer), $0.039.` With a single outcome the words have no number: `(gave an empty answer)`. When no cost is recorded the line ends after the parenthesis.
3. causes, false alarms: the least number of judged objections counts per agent, 3 of its own, in place of 5 for the whole job.
4. runTime: a run with no timed step is counted with the runs left out (rename `rebuilt` to `leftOut` if its text in AnalysisTime.tsx then reads right for both: `1 run has no recorded times inside and is left out.`).
5. dataRows, the guard against formulas: spaces and line breaks before the sign do not hide it.
6. tables.css: the button of a header fills its cell (`width: 100%`, aligned as its column), so a click anywhere on the header sorts.
7. judge.ts: remove the doc comments of lastVerdicts and findingsWith, which are private.
8. tower-info.spec.ts: settledOffset waits until three reads 250 ms apart agree, not two; on a busy machine two reads can agree while the scene still glides.
9. Tests for 1 to 5, with one agent and with two.

Files: src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/runTime.ts, src/app/trace/AnalysisTime.tsx (optional), src/app/trace/dataRows.ts, src/app/trace/tables.css, tests/trace-judge.test.ts, tests/trace-causes.test.ts, tests/trace-data.test.ts, tests/trace-runtime.test.ts, e2e/tower-info.spec.ts
