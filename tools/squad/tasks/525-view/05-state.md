# 525-view 05: the state of the two workspaces

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/app/store.ts, src/app/live.ts (how a store fetches), src/core/trace.ts, src/app/trace/{time,view}.ts, and lines 93-215 of prototypes/run-trace/src/main.js (the behaviour).
Verify: `run typecheck`, `run test` on tests/trace-store.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/store.ts: a zustand store `useTrace`, never mutated in place, with
   - `space: 'tower' | 'trace' | 'analysis'` (starts as tower), `jobs` (the list of /api/traces), `job?: TraceJob`, `status: 'idle' | 'loading' | 'error'`;
   - `range: [number, number]` as shares of the axis, at least 0.004 wide and inside 0 to 1; `compress` (true); `metric` (actions); `phase?: number`; `event?: string`; `hidden: Set<string>` (tracks); `picked: Set<string>` (event ids); `query`; `head` (1 = no playhead); `playing`; `speed`;
   - actions: `refresh()` (the list; an error or a refusal leaves it empty), `open(key)` (loads a job and resets range, phase, event, hidden, picked, query, head; a slower older answer never replaces a newer one), `goTo(space)` (trace and analysis load the newest job when none is open), `setRange`, `showPhase(index, extend)` (range from its first event to the next phase's first), `openEvent(id)` (shows its track again and widens the range when the event is outside it, moves the playhead to its end when one is on), `step(direction)`, `nextProblem()`, `toggleTrack(track, only)`, `pick(ids, add)`, `search(query)`, `reset()`.
2. New src/app/trace/selectors.ts, pure functions of that state: `axisOf`, `shownEvents` (range and tracks), `focusedEvents` (then picked and query; the query matches title, agent, files and step names, any case), `scopedPhases` (phases with only the focused events, empty ones dropped). Each keeps its last result while its inputs are the same objects, so a component can select it without looping.
3. Tests: every action, the range limits, the late answer, step at both ends, a query with no match, the same reference from a selector called twice.

Files: src/app/trace/store.ts+, src/app/trace/selectors.ts+, tests/trace-store.test.ts+
