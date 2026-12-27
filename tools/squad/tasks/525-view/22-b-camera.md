# 525-view 22b: the camera belongs to the person during a replay

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,framing.ts,towerModel.ts,store.ts,BarControls.tsx}, tests/trace-camera.test.ts, tests/trace-tower.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-camera.test.ts and tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): during a replay the playhead moves at every frame. Each time the whole tower is built again and the camera is aimed again, so nobody can turn the tower.

1. The camera is aimed only when the framing itself changes: another job, phase, event or free area. Moving the playhead, picking events and searching never move it.
2. The model is built again only when an event passes the playhead, not at every frame: a pure `passedCount(job, compress, head): number` in towerModel.ts (all events when head is 1) is what TimeTower selects from the store, and towerModel takes it in place of head, dimming the events after that count in order of start. Tests: two heads between the same two events give the same count; the dimmed marks are the same as before for a head in the middle.

Files: src/app/trace/TimeTower.tsx, src/app/trace/towerModel.ts, src/app/trace/framing.ts (optional), tests/trace-tower.test.ts, tests/trace-camera.test.ts (optional)
