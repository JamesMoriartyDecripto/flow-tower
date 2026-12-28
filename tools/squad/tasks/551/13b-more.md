# 551 13b: three cards kept from the old page

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/AnalysisTime.tsx lines 56-98, src/app/trace/AnalysisReads.tsx, src/app/trace/AnalysisAnswers.tsx, src/app/trace/chartParts.tsx, src/app/trace/board/ToolsChart.tsx, src/app/trace/board/board.css, src/app/trace/workRows.ts lines 150-165, tests/trace-board-runs.test.ts lines 1-40. All you need is there: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the board takes the place of the folded sections, and these three cards stay.

New src/app/trace/board/MoreCharts.tsx, one exported component `MoreCharts({ events, onPick })` that draws, as Cards:

1. `Where did the time of the runs go?`: the content of RunTimeCard of AnalysisTime.tsx, from runTimes, with the same words. Not there when it has no rows.
2. `What was read again and again?`: the content of ReadsCard of AnalysisReads.tsx, from rereads and repeats, drawn with `Bar` (name, onPick, label `3 runs`), not with its own markup; onPick comes from the props, not from the store. Not there when there is nothing.
3. `What went well, and what went wrong?`, wide: two lists side by side when there is room, one under the other when there is not, from well and wrong, with the headings Went well and Went wrong; a point with events is a button that picks them, with the words and marks of AnalysisAnswers.tsx. An empty list says `Nothing by these rules.`. Under them one line from checkCounts, only when a run started a check: `Checks the runs started: 5 passed at once, 3 after a fix, 0 still fail.`

Leave the old files alone: a later step deletes them.

New tests/trace-board-more.test.ts (renderToStaticMarkup): each card is there with its data and not without it; the line of the checks has the right counts, and is not there when no run started one; a file read by two runs shows `2 runs`; a point with no events is not a button.

Files: src/app/trace/board/MoreCharts.tsx+, src/app/trace/board/board.css (optional), tests/trace-board-more.test.ts+
