# 525-view 17b: save and open a timeline

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{opened,texts,store}.ts, src/app/trace/{BarControls,TraceSpace}.tsx, src/app/hud/{dialog.ts,PdfMenu.tsx,Settings.tsx}, src/app/App.tsx.
Verify: `run typecheck`, `run test` on tests/trace-share.test.ts and tests/shortcuts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/Share.tsx: a button Share in both spaces opens a dialog: Save without prompts, Save everything (says it holds prompts and source code), your name (optional, empty at first), Open a file. The words say that known kinds of keys are taken out and no filter knows them all. The file is named after the job, ending in .tower.
2. A .tower file dropped on the page opens in any space, and Settings gets one line, "Open a timeline file", so the first file can be opened with no tab on screen.

Files: src/app/trace/Share.tsx+, src/app/trace/BarControls.tsx (optional), src/app/trace/TraceSpace.tsx (optional), src/app/trace/trace.css (optional), src/app/hud/Settings.tsx (optional), src/app/App.tsx
