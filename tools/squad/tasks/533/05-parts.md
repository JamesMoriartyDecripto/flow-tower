# 533 05: the ruler and one event become components

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Lanes.tsx, src/app/trace/barModel.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): before the lanes can slide, the parts that change at every frame must be apart from those that do not. Nothing changes on screen in this step.

1. New Ruler.tsx: `Ruler({ job, clipWidth })`, the content of `.ruler` (gap labels and ticks) with the code that computes gaps, ticks and labels for it. It reads the live `range` from the store by itself.
2. New LaneEvent.tsx: one event button, wrapped in React.memo, with props `event`, `left`, `width`, `top`, `px`, `on`, `picked`, `onOpen(event, e)`; tonesOf and the two pixel limits it uses move there. The same classes, label and content as now.
3. Lanes.tsx uses both. Its click handler is one useCallback for all the events, which reads `picked` from the store when it runs, so it never changes.
4. The rows of a lane come from all the events of the job (laneRows over eventsOf(job)), kept in a useMemo by job: an event never changes row, and a lane never changes height while scrolling.
5. Test in tests/trace-lanes.test.ts: laneRows over all events gives each event one row, and two events that overlap in time never share it.

Files: src/app/trace/Lanes.tsx, src/app/trace/Ruler.tsx+, src/app/trace/LaneEvent.tsx+, tests/trace-lanes.test.ts
