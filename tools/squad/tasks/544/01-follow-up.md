# 544 01: a remark on the last answer is not noise

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment, and the comment of a constant you change must stay true. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/voice/decide.ts lines 10-40 and 150-200, src/core/voice-intents.ts, src/core/voice-trace-intents.ts, tests/voice-explain-intents.test.ts lines 78-125, tests/voice-trace-decide.test.ts lines 1-40 and 140-155. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/voice-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#544): just after an answer the person is most likely talking to the app, yet `IGNORE_AFTER_REPLY` makes it easier to drop what they say. Real follow-ups were dropped at 0.83, 0.83 and 0.90.

1. decide.ts: after a recent reply, an ignore is trusted only at 0.97 or more, never at less than IGNORE_MIN nor than the threshold. Without a recent reply nothing changes.
2. The text of `ask_agent`, in both intent files, also names: a remark on what the app just said, a check of it ("so it cost about ten cents?", "is that right?"), and a complaint that the app did not hear. The text of `ignore` says: speech to somebody else, not a remark on the app's last answer.
3. Tests: with a recent answer 0.83 and 0.90 are not dropped and 0.98 is; without one 0.85 is not and 0.95 is; the same for decideTrace. The present test that expects the drop at 0.85 is turned round.

Files: src/app/voice/decide.ts, src/core/voice-intents.ts, src/core/voice-trace-intents.ts, tests/voice-explain-intents.test.ts, tests/voice-trace-decide.test.ts
