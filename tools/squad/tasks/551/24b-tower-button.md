# 551-24b: the button says that it saves a .tower file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes or goes only where this task says so).
Read src/app/trace/Share.tsx lines 98-195, src/app/hud/Settings.tsx lines 222-228, e2e/trace.spec.ts lines 176-216.
Reuse: `Share` in src/app/trace/Share.tsx is the only component with this button and dialog; it is shown in BarControls.tsx (a job is open) and EmptyTrace.tsx (none is).
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

The button is called "Share": nobody reads there that it saves the job as a file.

1. Share.tsx: the button reads "Save or open .tower" when a job is open and "Open a .tower file" when none is. The heading and label of the dialog read "Save or open a .tower file" and "Open a .tower file". Its other texts stay. Keep the component name. Settings.tsx: the hint "Opens a .tower file saved with Share, in the trace space." becomes "Opens a .tower file saved from Trace or Analysis, in the trace space.".
2. e2e/trace.spec.ts: the four `getByRole('button', { name: 'Share', exact: true })` look for "Save or open .tower". Search tests/ and e2e/ for the old heading texts ("Share this timeline", "Open a timeline"; "Open a timeline file" in Settings is another button and stays).

Skills: tests
Files: src/app/trace/Share.tsx, src/app/hud/Settings.tsx, e2e/trace.spec.ts
