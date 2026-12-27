# 534 21: the data table and the jobs charts at their full size

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisData.tsx, src/app/trace/dataRows.ts, src/app/trace/AnalysisTrend.tsx, src/app/trace/AnalysisReads.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, src/app/trace/tables.css, src/app/trace/bar.css lines 25-60, tests/trace-data.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test tests/trace-data.test.ts tests/trace-trend.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): seen in the browser at 1600x1000: the data table and the jobs charts sit in the first of three columns, so 7 of the 12 columns are hidden; the line of each jobs chart is drawn far below its frame because `.card svg` sets `height: auto`; its dots are tall ovals because every button is at least 24px high; the search field is white; the phase reads 0, 3, 4 instead of its name; the CSV has "3 min" and "$0.027", which a spreadsheet cannot add up.

1. The children of a fold that are not cards (`.data`, `.trend-group`) take the whole width: `grid-column: 1 / -1`. The table fills it, its head stays in view while its rows scroll, and the three jobs charts are side by side from 700px of the container.
2. The jobs charts: `.trace-charts .trend svg` keeps the height of its frame (120px). The button of a dot is 24px by 24px and transparent, and the dot is a round 8px mark in its middle (a ::before), 10px and orange for this job; its label is above it.
3. dataRows takes the job's phases: the cell of the phase shows the phase's name and sorts by its number; the column is text, aligned left.
4. toCsv writes the raw values: Time as ISO 8601 in UTC, Duration as whole milliseconds under the header `Duration (ms)`, Cost as a plain number under `Cost (USD)`, tokens as numbers, an unknown value as an empty cell. The first line starts with a byte order mark so that spreadsheets read UTF-8. The guard against formulas stays.
5. The search field and the buttons of the bar over the table look like those of the time bar (dark ground, `var(--line)` border, the same font); the pressed level has the accent ground, as the workspaces' tabs have.
6. The names in "What was read again and again?" are aligned left also on two lines, and break only after a `/` or when they do not fit.
7. A fold's content starts 14px under its line and ends 24px above the next fold.
8. Tests: the phase's name in the cell and its order; a CSV row with ISO time, 183000, 0.027 and an empty cell; the byte order mark.

Files: src/app/trace/AnalysisData.tsx, src/app/trace/dataRows.ts, src/app/trace/Analysis.tsx, src/app/trace/AnalysisReads.tsx (optional), src/app/trace/charts.css, src/app/trace/tables.css, tests/trace-data.test.ts, src/app/trace/AnalysisTrend.tsx (optional)
