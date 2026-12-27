# 525-view 09b: one event, in words

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/core/trace.ts, src/app/trace/{Details.tsx,words.ts,store.ts,time.ts,view.ts,tones.ts}, src/app/hud/MarkdownView.tsx, prototypes/run-trace/src/panels.js.
Verify: `run typecheck`, `run test` on tests/trace-words.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/EventDetails.tsx: for a run its agent, title, figures (duration, cost, model calls, input tokens, share cached), "Did not finish: …" when it failed, the strip of what it did in order with a legend, the files it edited, and its findings: severity, text, why, suggested fix, then the outcome with its reason, or "No outcome recorded". For another event its title, time, commit and note. A link of an event opens in a new tab with rel noopener noreferrer. Details shows it when an event is open.

Files: src/app/trace/EventDetails.tsx+, src/app/trace/Details.tsx (optional), src/app/trace/trace.css (optional)
