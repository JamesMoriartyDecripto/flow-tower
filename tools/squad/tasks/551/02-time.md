# 551 02: the pauses, and the money spent so far

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/stats.ts lines 25-100, src/app/trace/chartRows.ts lines 1-25, src/app/trace/time.ts lines 20-32, tests/trace-stats.test.ts lines 1-80, tests/trace-charts.test.ts lines 1-76. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the first chart of the board shows the waits and the money spent so far. This step gives it two small pure functions. Both are below in full or nearly: write them first, then the tests.

1. stats.ts: `pauses(events): { start: number; end: number; after: TraceEvent; before: TraceEvent }[]`, the stretches with nothing recorded, in time order: the loop of longestPause, which now takes the longest of them: its result `{ ms, before }`, its callers and its tests stay as they are. `after` is the event that ends last before the pause; among equal ends, a run.
2. chartRows.ts: `spendSteps(events, axis, range)`, which was there before 0c690b5e:
   ```ts
   /** The model runs in order of their end, each with the running cost and its place on the range. */
   export function spendSteps(events: TraceEvent[], axis: TimeAxis, range: [number, number]): SpendStep[] {
     const runs = events.filter((e) => e.run !== undefined).sort((a, b) => a.end - b.end);
     let total = 0;
     return runs.map((event) => {
       total += event.run?.cost ?? 0;
       const at = (axis.x(event.end) - range[0]) / (range[1] - range[0]);
       return { event, x: Math.min(1, Math.max(0, at)), total };
     });
   }
   ```
   with `interface SpendStep { event: TraceEvent; x: number; total: number }`.
3. Tests: tests/trace-stats.test.ts for pauses (events that overlap give none; two pauses in order; the event before and after each; a run before another event that ends at the same time) and tests/trace-charts.test.ts for spendSteps (runs in order of end with the running total; a script event adds nothing; a run past the range stays at 1).

Files: src/app/trace/stats.ts, src/app/trace/chartRows.ts, tests/trace-stats.test.ts, tests/trace-charts.test.ts
