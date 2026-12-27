# 525-view 19b: nothing important behind a toggle

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{AnalysisReviews,AnalysisWork,AnalysisCost,AnalysisTime,chartParts}.tsx, src/app/trace/{charts.css,workRows.ts,chartRows.ts,tones.ts,time.ts}.
Verify: `run typecheck`, `run test` on tests/trace-charts.test.ts, tests/trace-work.test.ts and tests/trace-cost.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): three cards show only a title and a closed "Show as a table", and the reviews are plain bullet lists.

1. The tables of "Which files kept coming back?", "Who used which tools?" and "By model" are shown at once, inside `<div className="scroll-x">`, with no toggle. In the files table a cell shows the number of edits, and an amber "!" with the number of objections when there are any (title: "2 runs edited it, 1 objection names it"); its background is TONE.edit mixed with transparent, stronger for more edits.
2. "Did the reviews converge?" has one Bar per review phase with its findings by severity (TONE.high, TONE.medium, TONE.low; the label is their total), a Legend, and under it one line per review: agent and verdict. "How did the objections end?" has one Bar per outcome, scaled to the total, with its number. The table toggle of the first stays.
3. The spend chart writes the time (clock) of the start and of the end of the range under its axis.

Files: src/app/trace/AnalysisReviews.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/AnalysisCost.tsx, src/app/trace/AnalysisTime.tsx, src/app/trace/charts.css (optional), tests/trace-charts.test.ts (optional), tests/trace-work.test.ts (optional)
