# 544 02: one floor for what is ignored

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment. Every file under Files must change: do not finish before all points are done.
Read src/app/voice/decide.ts lines 10-40 and 150-200, tests/voice-explain-intents.test.ts lines 78-130, tests/voice-trace-decide.test.ts (the test about a recent answer). All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/voice-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#544): measured with the real model after step 01, remarks on an answer score at most 0.76 as `ignore`, and speech to somebody else 0.96 or more. A floor of 0.97 lets that noise through; the usual 0.9 parts them.

1. decide.ts: remove IGNORE_AFTER_REPLY. IGNORE_MIN is the floor with or without a recent answer; the threshold still counts when it is higher.
2. Tests: with a recent answer 0.83 is not dropped and 0.96 is, for decide and decideTrace; the cases that expect 0.90 to be heard go away.

Files: src/app/voice/decide.ts, tests/voice-explain-intents.test.ts, tests/voice-trace-decide.test.ts
