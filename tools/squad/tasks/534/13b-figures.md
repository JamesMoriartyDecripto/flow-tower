# 534 13b: figures a person can read in the model charts

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisModels.tsx, src/app/trace/time.ts (duration), src/app/trace/words.ts, src/app/trace/charts.css, tests/trace-models.test.ts.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): seen in the browser: times read `60461 ms`, tokens `46293`, the axis labels are black on a dark card, the names of the agents are centred, and every line of the context chart is stretched to the full width, so a run of 5 calls looks as long as one of 40.

1. words.ts: `tokens(n)`: `950`, `46k`, `1.2M`. A `callTime(ms)`: under 10 s one decimal (`5.2 s`), then whole seconds (`60 s`), from 2 minutes on duration(). Used for every such figure of the card, its titles and its labels; tokens a second stay whole.
2. The context chart: x is the number of the call, the same scale for all the lines, up to the longest run; the first and the last number stand under the axis with the word `call`. Every text has `fill: var(--dim)` or its line's colour. Two hairlines, at 0 and at the top, as the dots chart has.
3. The names in the cut answers are aligned to the left like the names of the other bars, underlined on hover and focus-visible. An agent with 0 cut has plain text, not a button.
4. Tests: tokens and callTime at their limits; two runs of 5 and 10 calls end at different x; no button for an agent with 0 cut.

Files: src/app/trace/AnalysisModels.tsx, src/app/trace/words.ts, src/app/trace/charts.css, tests/trace-models.test.ts, tests/trace-words.test.ts
