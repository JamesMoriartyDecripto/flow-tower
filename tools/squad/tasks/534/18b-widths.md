# 534 18b: the rest of the small-screen rules

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/charts.css, src/app/trace/Analysis.tsx (its imports), src/app/settings.ts lines 190-218. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test tests/read-scale.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): step 18 left three points: charts.css has 481 lines (limit 400), the grid `.cards` ignores the container and makes six columns on a wide window, and readScale has no test because settings.ts needs a browser.

1. Move `readScale` as it is from settings.ts to a new src/app/readScale.ts with no import; settings.ts imports it. tests/read-scale.test.ts: 1 used at 0.7 gives 1/0.7; 1 at 1 gives 1; 0.8 at 1 gives 1.
2. Move every rule about tables (`.table-scroll`, `.data…`, `.file-table`, `.objection-cell`, `.scroll-x`, `table`, `th`, `td`), with its container rules, from charts.css to a new src/app/trace/tables.css, imported in Analysis.tsx right after charts.css. Each rule moves once and the order among them stays the same. Both files are under 400 lines.
3. `.cards` follows the container as `.answer-cards` does: one column, two from 700px, three from 1100px. No auto-fit for it.
4. One rule for `.trace-charts .card` and one for `.trace-charts .card svg`: the ones that now appear twice are merged.

Files: src/app/readScale.ts, src/app/settings.ts, src/app/trace/charts.css, src/app/trace/tables.css, src/app/trace/Analysis.tsx, tests/read-scale.test.ts
