# 525-view 06b: the app shows one space at a time

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/App.tsx, src/app/trace/{Spaces.tsx,keys.ts,store.ts}.
Verify: `run typecheck`, `run test` on tests/trace-tabs.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. App.tsx: outside the tower space it does not render LayerNav, Legend, Controls, PhoneTabs, the hint, Inspector, NodeList, TowerInfo, LiveChips and the TowerScene, and renders a lazy `TraceSpace` (new src/app/trace/TraceSpace.tsx, default export, for now an empty `<main className="trace" aria-label="Trace">` or Analysis) inside the hud. The tower's own keys do nothing there; L, V, H, comma and ? still work, and L closes nothing.  Opening a project from the library goes back to the tower space.
2. App.tsx calls spaceKey before its other keys, not in the library and only when the tabs are shown.

Files: src/app/trace/TraceSpace.tsx+, src/app/App.tsx
