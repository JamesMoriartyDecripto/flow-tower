# 551-24a: a job is saved in one format, the .tower file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes or goes only where this task says so).
Read src/app/trace/dataRows.ts, src/app/trace/AnalysisData.tsx, src/app/trace/Analysis.tsx lines 140-156, tests/trace-data.test.ts, e2e/analysis.spec.ts lines 1-20 and 138-165.
Reuse: the .tower file is saved by src/app/trace/Share.tsx, on the time bar of Trace and Analysis; nothing new is needed here. `download` in src/app/trace/save.ts stays, Share.tsx uses it.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

A CSV holds only flat rows and cannot be opened in Flow Tower again; the .tower file holds the whole job. The CSV goes away.

1. AnalysisData.tsx: remove the button "Download CSV", `fileName`, the prop `name` and the imports left unused; Analysis.tsx no longer passes `name`. The doc comment no longer says "download". dataRows.ts: remove `toCsv` and everything only it uses (`csvValue`, `quote`, `guard`, `isNumber`, `ColumnDef`, `csvLabel`): search each name before you remove it.
2. Tests: remove the `describe('toCsv')` block of tests/trace-data.test.ts and the imports left unused. In e2e/analysis.spec.ts the case "All the data sorts by cost, filters by a word and downloads a CSV with the column names" becomes "All the data sorts by cost and filters by a word": remove its download part and the imports left unused, keep the rest.

Skills: tests
Files: src/app/trace/AnalysisData.tsx, src/app/trace/Analysis.tsx, src/app/trace/dataRows.ts, tests/trace-data.test.ts, e2e/analysis.spec.ts
