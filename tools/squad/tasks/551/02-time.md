# 551 02: what happened and what held it up: the rows

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/core/trace.ts lines 36-82, src/app/trace/stats.ts lines 25-100, src/app/trace/time.ts lines 85-150, src/app/trace/view.ts lines 55-90, src/app/trace/barModel.ts lines 1-75 and 100-108, src/app/trace/chartRows.ts lines 1-25, tests/trace-stats.test.ts lines 1-80. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the first chart of the board has one lane for each agent, a bar for each run, the automatic checks and the waits, over the money spent so far. This step is the pure model, on what stats, view and barModel already have.

1. stats.ts: `pauses(events): { start: number; end: number; after: TraceEvent; before: TraceEvent }[]`, the stretches with nothing recorded, in time order: the loop of longestPause, which now takes the longest of them and keeps its result and its tests. `after` is the event that ends last before the pause; among equal ends, a run.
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
3. New src/app/trace/board/timeModel.ts:
   - `timeShares(events): { all; agents; checks; waiting }` in ms, with span and busy: agents the busy time of the runs; checks what the events of kind `check` add to it; waiting the sum of the pauses of 1 s or more.
   - `agentLanes(events, max = 6): Lane[]` (Lane of barModel.ts): laneRows of the runs, one track for each agent in the order of tracksOf. With more than `max` agents, the max - 1 with the most run time keep their lane and the runs of the rest go, through rowsOf, in one last lane `other agents`.
   - `timeNote(events): string`: `Of 37 min, agents worked 19 min, automatic checks took 8 min and nothing was running for 10 min.` The parts for checks and for waiting are there only when they are over 0, and the last two parts are joined by ` and `. When the longest pause is 1 min or more, a second sentence: `The longest wait, 5.8 min, came after a run of reviewer that did not finish.`, `… came after a run of reviewer.`, or `… came after “<title>”.` (another event, cut to 60 characters). The longest wait has one decimal under 10 min, else `duration`.
4. Tests: tests/trace-stats.test.ts for pauses; new tests/trace-board-time.test.ts for the rest: runs in parallel, a check between two runs, a check that overlaps a run (it counts once, as agents), a wait after a failed run, 8 agents, no run, no cost, each form of the note.

Files: src/app/trace/stats.ts, src/app/trace/chartRows.ts, src/app/trace/board/timeModel.ts+, tests/trace-stats.test.ts, tests/trace-board-time.test.ts+
