# 525-audit 09d: one of each

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no lint or type suppression. Behaviour does not change.
Read src/app/trace/{store,barDrag,useTraceFrame}.ts, src/app/scene/hudFrame.ts lines 25-60, src/app/App.tsx lines 170-235, src/app/trace/TimeBar.tsx, tests/hud-frame.test.ts. Everything you need to know is below: do not search the repository, edit at once, and let `run typecheck` list what is left.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): no control and no screen reaches this code. The lead has checked every reader: remove it.

1. store.ts imports MIN_SPAN from barDrag.ts instead of its own constant; barDrag.ts must not import the store.
2. hudFrame.ts and useTraceFrame.ts: the `.trace-charts` panel is never on screen with the tower: stop measuring it. App.tsx useKeyboard: `onButton` repeats the return for a focused button higher up: delete it. TimeBar.tsx Overview: the fragment around one element goes.

Files: src/app/trace/store.ts, src/app/trace/useTraceFrame.ts, src/app/trace/TimeBar.tsx, src/app/scene/hudFrame.ts, src/app/App.tsx, src/app/trace/barDrag.ts (optional), tests/hud-frame.test.ts (optional)
