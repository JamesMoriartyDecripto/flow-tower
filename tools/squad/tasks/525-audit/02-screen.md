# 525-audit 02: the right text for an event, and no exit from Trace on reload

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/app/trace/{Details,RawText,EventDetails}.tsx, src/app/App.tsx (useTowerOnOpen), src/app/store.ts (setWorkspace, the stack), e2e/trace.spec.ts, e2e/trace-data.ts.
Verify: `run typecheck`, `run test` on typecheck only; the lead runs the browser tests; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved both in the browser.

1. Details.tsx: EventDetails is reused when the open event changes, so RawText keeps the text of the event before. Give EventDetails `key={open.id}`. "Whole job" in the trail calls showWhole, so the range of the phase does not stay.
2. App.tsx useTowerOnOpen: every reload of the workspace makes a new stack array and sends the reader back to the tower. The effect must depend on what is open, a string made of the ids in the stack, not on the array.
3. e2e/trace-data.ts and trace.spec.ts: the mock of a text answers a different body for each hash. New tests: open one run's prompt, press the right arrow to the next run, open its prompt, and see the second body and not the first; in Trace, `window.__flowTower.store.getState()` applies a fresh copy of the same workspace (as the live reload does) and the Trace tab is still the current one.

Files: src/app/trace/Details.tsx, src/app/App.tsx, e2e/trace.spec.ts, e2e/trace-data.ts (optional)
