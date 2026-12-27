# 534 17: all the data, in a table

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/words.ts, src/app/trace/time.ts, src/core/trace.ts, src/app/trace/Share.tsx lines 1-60 (how a file is saved), src/app/trace/charts.css lines 100-150, tests/trace-words.test.ts lines 1-40.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): the charts answer the questions we thought of; a person with another question needs every row, to sort, filter and take away.

1. New src/app/trace/dataRows.ts, pure: `dataRows(events, level)`: level `events`, one row for each event; level `steps`, one for each call and tool of the runs. Columns: time, phase, who, kind, name, model, target, duration, cost, input tokens, output tokens, result (`ok`, `failed`, `cut`), each with a text to show and a value to sort by; an unknown value is an empty text and sorts last both ways. `sortRows(rows, column, down)`, `filterRows(rows, words)` (every word, in any column, case ignored). `toCsv(rows)`: RFC 4180 quotes, and a cell that starts with = + - @ tab or return gets a ' in front unless it is a number.
2. New src/app/trace/AnalysisData.tsx: a switch Events | Calls and tools, a search field, the count `<shown> of <all>`, a button `Download CSV`, and the table: header buttons sort (aria-sort), numbers to the right, 100 rows and a button `Show 100 more`. A click on a row opens its event with onOpen. `download` moves from Share.tsx to a new src/app/trace/save.ts, taking a Blob part and a type, and both use it. The file is named `<job title or job>-<level>.csv`, with only letters, digits and dashes.
3. Analysis.tsx: a Fold `All the data`, hint `every event, to sort, filter and download`, last, with its jump button.
4. Tests in tests/trace-data.test.ts: both levels, sort with unknown values, two words, a quote, a comma and a new line in CSV, a cell `=1+1`, a negative number.

Files: src/app/trace/dataRows.ts, src/app/trace/AnalysisData.tsx, src/app/trace/save.ts, src/app/trace/Share.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-data.test.ts
