# 588-5 04: an edit settled by a later merge, and a test that fails on a busy machine

Rules: English only; edit only the files named in `Files:`; TypeScript strict; change no existing expectation.
Read tests/trace-judge.test.ts (the last `describe`), tests/trace-tower-figures.test.ts (the test with 500 jobs of 400 runs), tests/analysis-cli.test.ts line 76 for how a limit is given.
Reuse: the helpers of each file.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the test with 200,000 events takes 1.6 s alone and went over the default 5 s on a busy machine. It guards against a time that grows with the square of the events, which took 30 minutes, so a limit of 30 s still catches it.

1. tests/trace-tower-figures.test.ts, that test: `{ timeout: 30_000 }` as the second argument, and `towerFigures(jobs)` called once, its result used by both expectations.
2. Append to the last `describe` of tests/trace-judge.test.ts: a merge, an edit and a second merge give `yes` with the proof `merge`; an approval, an edit and a merge give `yes` with the proof `merge`; an approval, an edit and a passed gate give `yes` with the proof `gate`.

Files: tests/trace-tower-figures.test.ts, tests/trace-judge.test.ts
