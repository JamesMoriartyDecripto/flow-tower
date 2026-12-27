# 534 05: the four answers on the page

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/nodeRows.ts, src/app/trace/normal.ts, src/app/trace/chartParts.tsx, src/app/trace/charts.css lines 1-110, src/app/graph.ts lines 55-85, src/app/store.ts lines 45-65 and 150-165, tests/trace-tabs.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): the page must answer in the order of the questions a person has: did it work, what went well and wrong, what to improve, is it normal.

1. New src/app/trace/AnalysisAnswers.tsx with four cards, in one section `Answers` at the top of the page, in place of the sections `What stands out` and `What went wrong, and when?`, which go away with their buttons:
   - `Did it work?`: the answer in large type (`Yes`, `Not yet`, `No`, `Not recorded`), its line, then openItems under `Still open`. It speaks of the whole job: say so in the note when the range is only a part.
   - `What went well, and what went wrong?`: two lists. An empty one says `Nothing by these rules.`
   - `What to improve in the tower?`: the proposals first, each with its text and `Look at <look>.`; `Nothing here needs a change, by these rules.` when there is none. Then a table with a row for each node: Node, Model, Runs, Finished, Cost, Lost, Failed calls, Objections, Right. The last two only when some row raised one. The table scrolls inside its card.
   - `Is this normal?`: the rows of compare, `now` beside `usual`; with fewer than 3 earlier jobs `Only <n> earlier jobs of this tower are recorded: at least 3 are needed to compare.`
2. A point or a proposal with events is a button that selects them (onPick). The name of a node is a button that opens it in the Tower tab: a prop `onNode(node)`. In Analysis(): goTo('tower') of the trace store, then select(node) of the app store when the tower on screen has that node; when it does not, the name is plain text. Keep that check in a pure function `hasNode(tower, node)` with a test.
3. remarks() stays for the voice, for now.
4. Tests in tests/trace-tabs.test.ts or a new tests/trace-answers.test.ts: with renderToStaticMarkup, the answers of a small job, one with no reviews, one with fewer than 3 earlier jobs.

Files: src/app/trace/AnalysisAnswers.tsx+, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-answers.test.ts+, tests/trace-tabs.test.ts (optional), tests/trace-charts.test.ts (optional), e2e/trace.spec.ts (optional)
