# 525-view 12e: what is under the pointer

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,towerModel.ts,TraceSpace.tsx,time.ts}, src/app/hud/Tooltip.tsx.
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/hover.ts: a small zustand store `{ id?: string; x: number; y: number }`. TimeTower sets it from onPointerMove and onPointerOut of the Marks. New src/app/trace/TowerTip.tsx, rendered by TraceSpace: a label next to the pointer with the event title, agent and duration, kept inside the window, with pointer-events none. Nothing while a button of the mouse is down.

Files: src/app/trace/hover.ts+, src/app/trace/TowerTip.tsx+, src/app/trace/TimeTower.tsx, src/app/trace/TraceSpace.tsx, src/app/trace/trace.css
