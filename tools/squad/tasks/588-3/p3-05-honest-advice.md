# 588 p3-05: no advice is called gone without enough jobs

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; a comment only on an export, never on a private function; append to the existing test files, change an assertion only where an item below changes its text; invented names in the tests.
Read src/app/trace/towerFigures.ts, src/cli/analysis.ts, tests/trace-tower-figures.test.ts, tests/analysis-cli.test.ts.
Reuse: `MIN_EARLIER` (src/app/trace/normal.ts), `NodeFigure.jobs`, `section`, `adviceLine`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): with 3 jobs before a date and none after it, the command prints `Advice gone`: an improvement that nobody saw. The same happens when a node was renamed, because its old key does not run any more. "Nodes that changed" lists nearly every node, because the number of runs is part of what is compared.

1. src/app/trace/towerFigures.ts, `beforeAfter`: advice is `gone`, `new` or `still` only when its node ran in at least `MIN_EARLIER` jobs on both sides (`jobs` of the node with that key). Any other advice, from either side, goes once in a fourth list, `advice.unsure`.
2. src/cli/analysis.ts, the comparison: a section `Advice with too few jobs to compare` for `unsure`, only when it is not empty.
3. `Nodes that changed` leaves out the number of runs when it compares the two sides: a node is there when its share finished, median cost, median time or share of failed calls differs, or when one side did not run it. The line still shows the runs.
4. src/cli/analysis.ts: remove the doc comment on the private `localMidnight`; rename it if the name alone is not clear.
5. Tests: 3 jobs before and none after: nothing gone, one unsure; a renamed node: nothing gone or new; 3 and 3 with the node in all of them: gone, new and still as before; two sides with the same figures and a different number of runs: no changed node.

Files: src/app/trace/towerFigures.ts, src/cli/analysis.ts, tests/trace-tower-figures.test.ts, tests/analysis-cli.test.ts
