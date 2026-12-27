# 525-view 12d: one floor at a time, with names

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,towerModel.ts}, src/app/scene/TextBatch.tsx (TextItem).
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. towerModel takes `phase` in its view: with a phase open the floors above it are left out and those below it are dim (colour DIM); with none, all floors as today. The floor indexes used by framing.ts and by the plates stay those of the job.
2. towerModel returns `names: { text, x, y, z }[]`: with a phase open, the agent of each model run on that floor, in front of its marker; a name closer than 1.6 units to one already kept on the same row is left out, and the open event always has its name. TimeTower draws them in the TextBatch of the titles, flat: false, fontSize 0.32. Titles become fontSize 0.9 so they can be read from the whole view. Test the names and the floors.

Files: src/app/trace/towerModel.ts, src/app/trace/TimeTower.tsx, src/app/trace/framing.ts (optional), tests/trace-tower.test.ts, tests/trace-camera.test.ts (optional)
