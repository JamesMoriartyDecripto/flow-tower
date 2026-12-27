# 531 05: the selection is visible before and during the replay

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/TimeTower.tsx, src/app/trace/towerModel.ts, src/app/trace/Ruler.tsx, src/app/trace/clip.ts, src/app/trace/store.ts (clipIds, clipSpans), src/app/trace/bar.css lines 100-240, tests/trace-tower.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): a person must see which stretch will play, and during the replay the tower must light only what is replayed.

1. Ruler.tsx: under the ticks, one soft amber band for each span of clipSpans(state) when clipIds(state) is not empty; class `clip-band`, `pointer-events: none`.
2. TimeTower.tsx and towerModel.ts: while head is under 1 and clipIds(state) is not empty, the events outside the clip stay dim, as events the head has not reached; those inside light as the head passes them, as now. Give the pure function that decides the colours the set of ids, optional.
3. Subscribe to the parts (event, picked, pinned, range, job) with useShallow or a memo: never return a new array from a store selector, which loops.
4. Tests in tests/trace-tower.test.ts: with a clip of one event of three, at the end of the job only that one is lit; with no clip, all three.

Files: src/app/trace/TimeTower.tsx, src/app/trace/towerModel.ts, src/app/trace/Ruler.tsx, src/app/trace/bar.css, tests/trace-tower.test.ts, src/app/trace/clip.ts (optional)
