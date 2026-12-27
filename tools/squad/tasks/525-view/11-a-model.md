# 525-view 11a: the shape of the time tower

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{view,store,selectors,tones}.ts, prototypes/run-trace/src/scene.js lines 1-97.
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): one floor per phase, first at the top; on each floor its events in order, with what they did stacked on them.

1. New src/app/trace/towerModel.ts, pure: from floorsOf give `{ floors: { title, y, width, depth }[], markers: { model, script, person }, cells, lines }`: positions, colours by tone or by who, the event ids of each instance, and colours dimmed for an event after the playhead, or out of the pick and the search. The event open is cyan, a failed one red.
2. tests/trace-tower.test.ts for towerModel: heights top to bottom, one instance per node, cell count, dimming by playhead, pick and search.

Files: src/app/trace/towerModel.ts+, tests/trace-tower.test.ts+
