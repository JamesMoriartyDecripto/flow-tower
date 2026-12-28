# 551 13c: the page is the board

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/board/Head.tsx lines 1-40, src/app/trace/board/tiles.ts lines 100-115, src/app/trace/board/Tiles.tsx lines 40-64, src/app/trace/board/FilesChart.tsx, src/app/trace/board/board.css, src/app/trace/costRows.ts lines 36-50, tests/trace-charts.test.ts, tests/trace-selection.test.ts. The props of the other charts are written here. All you need is there: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the board takes the place of the folded sections. Everything is open.

1. Analysis.tsx, AnalysisPanel. When a model ran in range, from the top: the jump row and Selection as today, `<Head job phases partial comparison onPick onNode tower />`, `<Tiles tiles={tiles(events, trend?.rows, comparison)} onJob />` (with no trend, onJob does nothing), then `<div className="board">` with five sections, each `<section className="board-part" aria-label="Time">` and so on, in this order:
   - Time: TimeChart (phases, hues, onPick)
   - Money: MoneyFlow (phases, hues, onPick), TriesChart (events, phases, hues, onPick of one event)
   - Reviews: ReviewFlow (events, hues, onPick), RoundsChart (phases, onPick)
   - Work: RunsChart (events, phases, hues, onPick), FilesChart (table, onPick, onFile), ToolsChart (events, onPick)
   - Models: ContextChart (events, hues, onPick of one event), SpeedChart (events, hues, onPick of one event)
   then `<MoreCharts events onPick />` of board/MoreCharts.tsx. A chart with no data already draws nothing by itself.
   hues is agentHues(eventsOf(job)): of the whole job, so a filter never repaints an agent. onPick is the onPick of the panel; a chart that gives one event gets `(e) => onPick([e])`.
   onFile is a new prop of AnalysisPanel, which Analysis gives as `search` of the trace store.
2. board.css: `.board-part { display: contents; }`, so all the cards share one grid. The cards are then no longer direct children of `.board`: every selector `.board > .card` and `.board > .wide` becomes `.board .card` and `.board .wide`.
3. After the board, always: a section with the heading `All the data` (h1) and AnalysisData, open, not a details.
4. The jump row has the buttons Answers, Time, Money, Reviews, Work, Models, All the data. One whose section is empty is not there: Money needs a known cost (costOf), Reviews needs reviewRounds, Work needs hasWork or a runDots row, Models needs callRates or contextLines. A button scrolls to the first card of its section: `ref.current?.firstElementChild` for the board parts, since a section with `display: contents` has no box. Keep the count of events.
5. With no model run in range: the words of today, then All the data.
6. Gone from Analysis.tsx: Overview, Figures, Fold, WORKING, IDLE and the imports of the old AnalysisTime, AnalysisCost, AnalysisModels, AnalysisReviews, AnalysisWork, AnalysisAnswers, AnalysisTrend. Do not delete those files: the next step does.
7. FilesChart.tsx: its prop `phases` is a FileTable: rename it `table`, and in tests/trace-board-files.test.ts too.
8. tests/trace-charts.test.ts, the describe of AnalysisPanel only, follows the page: the headings of the cards come in the order above; no `<details`, no `Show as a table`; a chart with no data is not there, nor its jump button; the words when no model ran; the count of events; an agent keeps its colour when the range leaves out the others. The tests of removed cards go. tests/trace-selection.test.ts: only what the new page changes.

Files: src/app/trace/Analysis.tsx, src/app/trace/board/FilesChart.tsx, src/app/trace/board/board.css, tests/trace-charts.test.ts, tests/trace-board-files.test.ts, tests/trace-selection.test.ts, src/app/trace/board/Head.tsx (optional), src/app/trace/board/Tiles.tsx (optional)
