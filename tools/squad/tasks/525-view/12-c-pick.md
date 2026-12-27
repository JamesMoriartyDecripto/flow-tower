# 525-view 12c: a click on the time tower

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,towerModel.ts,store.ts} only.
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. In TimeTower.tsx the Marks take the events of React Three Fiber: onClick on an instance (event.instanceId, event.stopPropagation()) opens the first of its events through openEvent; the pointer becomes a hand over it (gl.domElement.style.cursor). A click after a drag does not count: event.delta over 4 is ignored. A click that hits nothing (the Canvas has onPointerMissed; use a large transparent mesh or `useThree((s) => s.setEvents)` only if needed) goes one step back: event, then phase.
2. Each floor gets a plate: one InstancedMesh of UNIT_BOX for all floors, thin (0.02 high), colour var(--plate), slightly transparent, just under the outline. A click on it calls showPhase with its index. In towerModel.ts the open event keeps the colours of its cells and only its marker is cyan: today the whole stack turns cyan and hides what it did.

Files: src/app/trace/TimeTower.tsx, src/app/trace/towerModel.ts, tests/trace-tower.test.ts
