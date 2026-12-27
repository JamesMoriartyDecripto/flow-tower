# 525-view 10b: down to the raw data

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{EventDetails,RawText}.tsx, src/core/trace.ts, `select` and `findNode` in src/app/store.ts, src/app/trace/store.ts.
Verify: `run typecheck`, `run test` on tests/trace-text.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. EventDetails gains "Raw" at the end: each input by name (role, skills, task), the report, and "N tool calls" with one RawText pair (sent, answer) per call, in order, failed ones marked. What the model said between two calls is shown under "Reasons it stated". A result that is cut says "This result was cut when it was logged."
2. "Show in the tower" on a run whose `node` exists in the tower on screen: goes to the tower space with that node selected. When the tower on screen has no such node the button is absent.

Files: src/app/trace/EventDetails.tsx, src/app/trace/RawEvent.tsx+, src/app/trace/trace.css (optional)
