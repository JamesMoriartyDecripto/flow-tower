# 525-view 13a: from the keyboard

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read useKeyboard in src/app/App.tsx, src/app/trace/{keys,store}.ts, GROUPS in src/app/hud/Shortcuts.tsx, tests/shortcuts.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-tabs.test.ts and tests/shortcuts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. keys.ts gains `traceKey(event)` returning an action name, and App.tsx runs it in the trace and analysis spaces, never while a field has the focus: left and right previous and next event, up and down previous and next phase (up from the first: the whole job), Space replay or pause (not on a focused button), Home the whole job without filters, N next problem, I and O the range starts or ends at the open event, F only the open phase, / the search field, Esc one step back: event, phase, filters, then nothing. Tests: every key, with Ctrl, Alt and Meta, and in a field.
2. GROUPS gains a group "Trace and Analysis" with these keys. The rule of the GROUPS test (no clashing key) may skip that group against the others, not inside itself.

Files: src/app/trace/keys.ts, src/app/App.tsx, src/app/hud/Shortcuts.tsx (optional), tests/trace-tabs.test.ts (optional), tests/shortcuts.test.ts (optional)
