# 574 09: the sentence about a part of the job

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/trace/print/printModel.ts, tests/analysis-print.test.ts.
Verify: `run typecheck`, `run test tests/analysis-print.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. `viewOnPaper`: `scope` is there only when the view leaves out at least one event. A search that matches every event gives no sentence. Add the test.
2. `headerOf`: find the first start and the last end with one pass over the events, not by spreading them into `Math.min` and `Math.max`, which fails on a very long list. Add a test with 200,000 events, made of one event of a job repeated.

Files: src/app/trace/print/printModel.ts, tests/analysis-print.test.ts
