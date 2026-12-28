# 553-06: the first step of a turn can be asked before the turn starts

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/turn.ts from `stepPrompts` to the end, tests/voice-answer.test.ts.
Reuse: `post` (turn.ts), `stepPrompts`, `screenNow`, `toolsNow` build a step today inside `converse`. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The next step will ask the model for the first step of an answer while the user's pause is still running. Asking has no effect on screen: tools run only in `converse`.

1. turn.ts: `openTurn(text, notes, signal)` sends the first step of a turn and returns the promise of its response. `converse` takes an optional last parameter, that promise, and uses it as its first step instead of asking. The messages and the tools of a first step are built in one place for both. When the opening rejects and the signal of the turn is not aborted, `converse` asks the first step itself, once.

Tests, in tests/voice-answer.test.ts: `openTurn` then `converse` with it makes one chat call and gives its reply; the body sent by `openTurn` equals the one `converse` sends alone for the same words; an opening that rejects is asked again and the reply arrives; with an aborted signal nothing is asked again.

Skills: tests
Files: src/app/voice/turn.ts, tests/voice-answer.test.ts
