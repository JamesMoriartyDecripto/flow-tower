# 534 20: a selection never empties the Analysis page

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/selectors.ts, src/app/trace/AnalysisData.tsx, src/app/trace/charts.css lines 1-75, tests/trace-screen.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test tests/trace-selection.test.ts tests/trace-screen.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): seen in the browser: a click on "9 checks passed, none failed. show" picks 9 events of a script, and the whole page becomes "No model runs in this range.". The point that was clicked is gone too.

1. The cards of Analysis follow the range of the time bar, the hidden rows and the search, and no longer the picked events. The time bar still marks and names the picked events, as now.
2. A new component Selection in a new src/app/trace/AnalysisSelection.tsx, drawn when at least one event is picked. One line: `9 events selected` (`1 event selected`), the titles of the first 5 as buttons that open the event (onOpen), `and 4 more` when there are more, then the buttons `See in Trace` (goes to the Trace space and keeps the selection) and `Clear` (picks nothing).
3. The row of the jump buttons and the selection line are in one sticky block at the top, so the line stays in view while the page scrolls. The line never wraps: it scrolls sideways. role="status" on its first words.
4. When events are picked, `All the data` lists only those; with none it lists the events of the cards.
5. Every section scrolls to under the sticky block when a jump button is used: scroll-margin-top on the sections and the folds, 60px, and 100px when a selection is shown (a class on the panel).
6. When the range itself has no model run, the message stays and says what to do: `No model runs in this range. Widen it in the time bar.`; All the data is still drawn under it. The jump buttons then show only the sections that are drawn.
7. Tests in a new tests/trace-selection.test.ts, rendered to a string as trace-screen.test.ts does: with script events picked the answer of "Did it work?" is still drawn; the line names 5 of 9 and says "and 4 more"; no line with nothing picked; a range with no run draws no button "Cost".
8. Most of this is done in the working tree: keep it and finish it. Left to do: `tests/trace-charts.test.ts` line 28 does not type since the panel has new props, so give it the ones it lacks. In the line the words run into each other ("9 events selectedproject checkproject check"): 12px between its parts, the buttons framed like the jump buttons, 24px high, never shrunk. Each title has its time before it (`14:05 project check`), because several can have the same name.

Files: src/app/trace/Analysis.tsx, src/app/trace/AnalysisSelection.tsx, src/app/trace/charts.css, tests/trace-selection.test.ts, tests/trace-charts.test.ts, src/app/trace/AnalysisData.tsx (optional), src/app/trace/selectors.ts (optional), tests/trace-screen.test.ts (optional)
