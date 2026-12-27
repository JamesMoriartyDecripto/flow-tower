# 534 13: how the models behaved

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisReviews.tsx, src/app/trace/chartParts.tsx, src/app/trace/Analysis.tsx, src/app/trace/stats.ts lines 1-60, src/core/trace.ts lines 1-60, src/app/trace/costRows.ts, src/app/trace/time.ts, tests/trace-cost.test.ts lines 1-50.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): the page never says that answers were cut at their limit, how fast each model is, or how the context grows.

1. New src/app/trace/modelCalls.ts, pure:
   - `modelSpeed(events)`: one row for each model, most calls first: calls, `timed` (calls with a duration above 0), `usual` and `slow` milliseconds of the timed calls (the middle value, and the value that 9 calls out of 10 stay under), `perSecond` output tokens a second (the middle value of the calls over 500 ms with more than 50 output tokens), each undefined when there is none.
   - `cutAnswers(events)`: one row for each agent that has calls with `limited` recorded: `cut`, `known` (calls with it recorded), `events` (its runs with a cut call), the largest share first.
   - `contextLines(events)`: for each run with at least 5 calls that record inputTokens, in time order: `{ event, points: number[] }`.
2. New src/app/trace/AnalysisModels.tsx, `AnalysisModels({ job, events, onOpen, onPick })`, three cards, each left out when it has no data:
   - `Were answers cut short?`, note `A model stops when it reaches its output limit. The rest of the answer is lost.`: one Bar for each agent, cut against known, label `<cut> of <known>`, TONE.medium; the name is a button that picks the runs. When all are 0: `No answer was cut.`
   - `How fast was each model?`, note `Usual is the middle value. Slow is the call that 9 out of 10 stay under.`: a table Model, Calls, Usual, Slow, Tokens a second. Under 10 timed calls add `few calls` in dim.
   - `How much did the context grow?`, note `Tokens sent at each call of a run. One line for each run with 5 calls or more.`: an SVG with one 1.5px line for each run in var(--dim) at 45% opacity, the run with the largest last point in its agent colour with its agent and size as a label at the end; the axis starts at 0 and uses niceMax; each line has a title and an invisible 10px wide stroke to click, that calls onOpen. Under it, as text: `The largest reached <n> tokens, <x> times its first call.`
3. Analysis.tsx: a Fold `Models`, hint `cut answers, speed, context`, between Work and Cost, with its jump button, shown when one of the three has data.
4. Tests in tests/trace-models.test.ts: each function at its limits (no duration, 1 call, 10 calls), and the markup of a small job and of one with no calls.

Files: src/app/trace/modelCalls.ts, src/app/trace/AnalysisModels.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-models.test.ts
