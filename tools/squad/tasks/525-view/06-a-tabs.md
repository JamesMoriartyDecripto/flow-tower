# 525-view 06a: three tabs in the top bar

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read TopBar in src/app/hud/Chrome.tsx, src/app/trace/store.ts, src/app/staticData.ts, GROUPS in src/app/hud/Shortcuts.tsx, tests/shortcuts.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-tabs.test.ts and tests/shortcuts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the viewer of today stays the first screen, unchanged. Trace and Analysis appear beside it only when there is something to show.

1. New src/app/trace/Spaces.tsx: `<Spaces />`, a nav with aria-label Workspaces and three buttons Tower, Trace, Analysis (aria-current on the open one), after the logo in TopBar. It renders nothing in the static demo, or while the list of jobs is empty and no job is open. The list is refreshed when the app starts and when the window gets the focus again, at most once every 10 seconds.
2. New src/app/trace/keys.ts: `spaceKey(event)` returns the space for Shift+1, Shift+2, Shift+3 read from event.code (Digit1 to Digit3, so any keyboard layout works), or undefined.
3. GROUPS gains, under Navigate: `Shift+1 – 3`, "Tower, Trace, Analysis (when a job is recorded)". Tests for spaceKey: the three codes, with Ctrl, without Shift, with another key.

Files: src/app/trace/Spaces.tsx+, src/app/trace/keys.ts+, src/app/hud/Chrome.tsx (optional), src/app/hud/Shortcuts.tsx (optional), src/app/styles.css (optional), tests/trace-tabs.test.ts+
