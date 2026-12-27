# 534 08b: one objection, not 1 objections

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/judge.ts (openItems), tests/trace-judge.test.ts, and `grep` countOf once. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/trace-judge.test.ts and tests/voice-trace-report.test.ts; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): the page says `1 objections`.

1. judge.ts: every count of objections in a text uses countOf, so one is singular, and the verb agrees (`1 objection was`, `2 objections were`).
2. Tests: one and two for each of those texts. If tests/voice-trace-report.test.ts expects the wrong form, correct it there.

Files: src/app/trace/judge.ts, tests/trace-judge.test.ts, tests/voice-trace-report.test.ts (optional)
