# 525-view 19c: the frame sizes in the store

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/frames.ts, tests/trace-frames.test.ts, how src/app/settings.ts reads and writes localStorage.
Verify: `run typecheck`, `run test` on tests/trace-frames.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. useFrames also holds `shares: Shares`, first read from localStorage (key `flow-tower:trace-frames`; anything that is not two finite numbers gives DEFAULT_SHARES, and a storage that throws is ignored), and `setShare(frame: Frame, share: number)`, which keeps the other share and saves both. A pure `sharesFrom(text: string | null): Shares` does the reading, with tests for good text, broken JSON, a missing field, a string in place of a number and null.

Files: src/app/trace/frames.ts, tests/trace-frames.test.ts
