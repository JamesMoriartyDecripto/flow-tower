# 525-view 12a: the camera of the time tower

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,towerModel.ts,store.ts}, src/app/scene/{hudFrame.ts,Tower.tsx} (CameraControls and framings), tests/hud-frame.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-camera.test.ts and tests/hud-frame.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. CameraControls as in Tower.tsx, with three framings: the whole job, one phase, one event. New src/app/trace/framing.ts, pure: `framingOf(model, phase, event)` gives target, direction and the width and height to fit. The camera moves there smoothly, at once with reduced motion. No turning by itself. Tests for framingOf.
2. freeRect in hudFrame.ts also counts the panels `.trace-detail` on the left, `.trace-charts` on the right and `.trace-time` below. The framing fits the free area, and is taken again when a panel or the window changes size.

Files: src/app/trace/framing.ts+, src/app/trace/TimeTower.tsx, src/app/scene/hudFrame.ts (optional), tests/trace-camera.test.ts+, tests/hud-frame.test.ts (optional)
