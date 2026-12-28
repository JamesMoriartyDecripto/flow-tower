# 551 13a: parts of the tower, inside All the data

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/NodeTable.tsx, src/app/trace/AnalysisData.tsx and tests/trace-answers.test.ts. All you need is there: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the table of the nodes is one of the ways to read All the data, not a card of its own.

The code is already in the tree, from a step that stopped: NodeTable.tsx is new, AnalysisData.tsx has the third choice `Parts of the tower`. Two things are left.

1. NodeTable.tsx: the table is inside All the data, so it is not a Card any more: the `table-scroll` div is the root, and the table has `aria-label="Parts of the tower"`.
2. tests/trace-answers.test.ts, a describe for NodeTable: a node of the tower on screen is a button and one it does not have is plain text; the columns Objections and Right are there only when a run raised one; the table has its label.

Files: src/app/trace/NodeTable.tsx, src/app/trace/AnalysisData.tsx, src/app/trace/Analysis.tsx, src/app/trace/AnalysisAnswers.tsx, src/app/trace/board/Head.tsx, tests/trace-answers.test.ts
