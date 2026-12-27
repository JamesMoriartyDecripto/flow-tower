# 525-view 16a: secrets out of a text, in the browser too

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read tools/squad/redact.mjs, tests/squad-redact.test.ts or the closest test of redact.
Verify: `run typecheck`, `run test` on tests/trace-redact.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/core/redact.ts: the same rules as tools/squad/redact.mjs as `redact(text)`, which also writes the home folder of any path as `~`. A test runs both on the same samples and expects the same result.

Files: src/core/redact.ts+, tests/trace-redact.test.ts+
