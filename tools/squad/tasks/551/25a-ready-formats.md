# 551-25a: the number formats are made once, and the table uses them

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/core/numbers.ts, tests/numbers.test.ts, src/app/trace/dataRows.ts lines 45-105, src/app/trace/AnalysisData.tsx lines 40-60, tests/trace-data.test.ts lines 1-60.
Reuse: `dollars` and `count` of src/core/numbers.ts; `num` of dataRows.ts takes the function that shows the value. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Making an `Intl.NumberFormat` for each number takes 43 ms per 1000 numbers, against 0.6 ms with one made before; the table of a large job shows thousands.

1. numbers.ts: make the formats once, at the top of the module, for `dollars` (two and four decimals) and for `count`. What the functions return does not change: no expected value of tests/numbers.test.ts changes.
2. The table "All the data" prints 122185 where the rest of the app prints 122,185: in dataRows.ts the four token cells (input and output, of events and of steps) show their value with `count`, and the line "52 of 1234" of AnalysisData.tsx too. The `value` of a cell stays the plain number, so sorting does not change. A case in tests/trace-data.test.ts: 122185 input tokens show as "122,185" with value 122185.

Skills: tests
Files: src/core/numbers.ts, src/app/trace/dataRows.ts, src/app/trace/AnalysisData.tsx, tests/trace-data.test.ts
