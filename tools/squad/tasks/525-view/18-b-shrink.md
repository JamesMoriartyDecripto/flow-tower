# 525-view 18b: frames that step aside

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TraceSpace,FrameEdge,Details,TimeBar}.tsx, src/app/trace/{frames,keys}.ts, src/app/trace/trace.css, src/app/hud/phone.css, GROUPS in src/app/hud/Shortcuts.tsx.
Verify: `run typecheck`, `run test` on tests/trace-frames.test.ts, tests/trace-tabs.test.ts and tests/shortcuts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. Each of the two frames has a button that shrinks it to an icon in its corner, and the icon brings it back at the size it had. Z shrinks or restores both.
2. Under 900 px of width or 520 px of height the tower keeps the space and one frame at a time opens as a bottom sheet. Nothing is cut or covered from 320 by 480 to 3840 by 2160, or with the page zoomed from 25% to 500%.

Files: src/app/trace/TraceSpace.tsx, src/app/trace/FrameEdge.tsx (optional), src/app/trace/Details.tsx (optional), src/app/trace/TimeBar.tsx (optional), src/app/trace/frames.ts (optional), src/app/trace/keys.ts (optional), src/app/trace/trace.css (optional), src/app/hud/Shortcuts.tsx (optional), src/app/App.tsx (optional), tests/trace-frames.test.ts (optional), tests/trace-tabs.test.ts (optional)
