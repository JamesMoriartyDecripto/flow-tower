# 588 p2-06: only a person's request makes a wait theirs

Rules: English only; edit only the files named below; TypeScript strict; plain functions; no new comment; append to the existing test files, and change only the cases that state the old rule; invented names in the tests.
Read src/app/trace/board/improve.ts (`askedByPerson`, `waitImprovement`, `SECOND`), src/app/trace/board/timeModel.ts (`SECOND`), src/app/trace/judge.ts (`sentenceOf`), src/server/trace-db.ts (top comment).
Reuse: `SECOND` of src/app/trace/board/timeModel.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the records of a job also hold decisions, which count as made by a person even when an agent wrote them. The pause before one is work that could start sooner: on the jobs already recorded the advice disappeared from eight of them.

1. src/app/trace/board/improve.ts: a pause waited for a person only when the event that ends it is a run with `askedBy` `person`. The `who` of the event no longer counts. `SECOND` is exported by timeModel.ts and imported here, not defined twice.
2. src/app/trace/judge.ts: `sentenceOf` adds the full stop only when the text does not already end with `.`, `!`, `?` or `…`.
3. src/server/trace-db.ts: the top comment says that the store is written by the squad runner and by `flow-tower record`.
4. Tests: a pause that ends with a decision of a person still gives the advice; one that ends with a run asked by a person does not; an outcome that ends with `!` has no full stop after it.

Files: src/app/trace/board/improve.ts, src/app/trace/board/timeModel.ts, src/app/trace/judge.ts, src/server/trace-db.ts, tests/trace-board-improve.test.ts, tests/trace-judge.test.ts
