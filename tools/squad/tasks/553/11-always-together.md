# 553-11: the choice and the first answer step always start together

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/ahead.ts, src/app/voice/early.ts, src/app/voice/voice.ts (`handle`), src/app/voice/route.ts, tests/voice-ahead.test.ts.
Reuse: `askDecision` (route.ts), `openTurn` (turn.ts), the body of `prepareAhead` from `new AbortController()` on. No new way to ask is written.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The early text often arrives just after the clip is cut (median 1.03 s after the speech, the pause ends at about 1.1 s). Then nothing was prepared, and `handle` asks the decision model first and the agent only after its answer: two paths for the same thing, and the slower one in about a third of the phrases.

1. ahead.ts: the part of `prepareAhead` that starts the decision and the opening becomes `askBoth(text, { agent, decideAt })`, which gives an `Ahead`; `prepareAhead` keeps the choice of what to prepare and calls it. `handle`, once it knows that the phrase goes on past the parser, uses what was prepared when it is still right, else `askBoth`; a pick asks no decision, as now. `handle` no longer calls `askDecision`, and the turn's AbortController, its verdict and its opening always come from the same `Ahead`. Everything after that stays: a decision that acts or ignores, or a stopped session, cancels the opening.
2. ahead.ts and early.ts: remove the trailing comments on the two `catch(() => undefined)` lines; one small named function used by both says it instead.

Tests, in tests/voice-ahead.test.ts: a clip with no early copy, for a question, starts the decision and the chat call before either answers, and is answered once; a clip whose decision acts cancels that chat call and acts once. The existing cases stay.

Skills: tests
Files: src/app/voice/ahead.ts, src/app/voice/early.ts, src/app/voice/voice.ts, tests/voice-ahead.test.ts
