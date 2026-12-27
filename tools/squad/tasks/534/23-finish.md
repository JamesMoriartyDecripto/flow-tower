# 534 23: the headers of the data table, and four browser cases

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/dataRows.ts lines 30-50 and 120-170, src/app/trace/tables.css lines 26-60, src/app/trace/words.ts lines 20-35, tests/trace-data.test.ts lines 85-130, tests/trace-words.test.ts, e2e/analysis.spec.ts, e2e/trace-helpers.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the two test files, one at a time; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#534): on screen the header says `Duration (ms)` over cells like `106 s`: those units belong to the CSV only. The table stops at two thirds of the panel. Four browser cases read the page wrongly.

1. dataRows.ts: the labels on screen are `Duration` and `Cost`. A column may have `csvLabel`, used by toCsv alone: `Duration (ms)` and `Cost (USD)`. The header of the CSV stays as it is now.
2. tables.css: the data table is at least as wide as its frame (`min-width: 100%`).
3. words.ts: callTime(0) is `0 s`; from 1 ms to 49 ms it is `under 0.1 s`.
4. analysis.spec.ts:
   - the closed sections: the fold of Cost is found by its `.fold-name`, as the case of the jump buttons does;
   - the node's name: `stack` holds ids of towers, so the tower is `workspace.towers[id]` with the last id of the stack; type it in FlowTowerWindow;
   - the CSV: the header must have `Duration (ms)`, `Cost (USD)` and every other label on screen.
5. Tests: the two labels on screen and in the CSV; callTime at 0, 1, 49 and 50 ms.

Files: src/app/trace/dataRows.ts, src/app/trace/tables.css, src/app/trace/words.ts, tests/trace-data.test.ts, tests/trace-words.test.ts, e2e/analysis.spec.ts, e2e/trace-helpers.ts (optional)
