# 525-view 16b: one job as one file

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/core/{trace,redact}.ts, prototypes/run-trace/src/trace-file.js (limits, order of checks and messages to keep).
Verify: `run typecheck`, `run test` on tests/trace-file.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): a teammate gets one job without a server. The file comes from another person, so reading it trusts nothing.

1. New src/core/trace-file.ts: `packJob(job, { texts, full, from, made })` to bytes and `unpackJob(bytes)` to `{ made, from, full, job, texts }`. The first five bytes are FTWR and the version 2, then gzip of JSON. A zod schema lists every field of TraceJob; what it does not list is dropped, in both directions. `texts` is hash to body, a body kept only when an event refers to it; full false leaves out inputs, tool input and output and what the model said, and keeps reports. Every text goes through redact while packing.
2. Limits: 40 MB file, 200 MB unpacked (stop while unpacking), 5,000 events, 50,000 parts. Times inside 1998 to 2100, end not before start, event ids unique, a url only http or https, hashes 64 hex digits.
   Messages a person can read: not a timeline, made by a newer version, made by an old trial version (version 1), too large, damaged, not valid.
   Tests: round trip full and short, each limit, each message, a field that is not listed, a `javascript:` url, a truncated file.

Files: src/core/trace-file.ts+, tests/trace-file.test.ts+
