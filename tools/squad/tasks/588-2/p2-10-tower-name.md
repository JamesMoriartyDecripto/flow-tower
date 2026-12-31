# 588 p2-10: one rule for the name of a tower

Rules: English only; edit only the files named below; TypeScript strict; plain functions; no comment on a private helper; append to the existing test files; invented names in the tests.
Read src/app/trace/scope.ts (`norm`, `belongs`), src/core/trace-stage.ts, tests/trace-stage.test.ts, the test file of scope.
Reuse: `norm` of src/app/trace/scope.ts:16.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): a job belongs to a tower when the names are equal without looking at case and outer spaces (scope.ts:27). The stages need the exact name (trace-stage.ts:16,23). A job that names "syllabus forge" shows under "Syllabus Forge" with every declared stage ignored.

1. `norm` moves to src/core/trace-stage.ts as the exported `towerKey(name: string)`, with a one-line doc comment; scope.ts imports it. One definition, no copy.
2. src/core/trace-stage.ts: the lookup uses `towerKey` on both sides. The node stays exact.
3. Append to tests/trace-stage.test.ts: another case and outer spaces find the stage; another name does not.

Files: src/core/trace-stage.ts, src/app/trace/scope.ts, tests/trace-stage.test.ts
