# 553-06: the choice and the first answer step start during the pause

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/early.ts, src/app/voice/route.ts, src/app/voice/turn.ts from `stepPrompts` to the end, src/app/voice/voice.ts from `async function start` to the end, src/app/voice/toolset.ts, src/app/voice/noise.ts (`stripNoise`, `isHallucination`), tests/voice-early.test.ts.
Reuse: `routeOf`, `parseNow`, `askDecision` (route.ts), `screenNow` (toolset.ts:30) as the mark of what was on screen, `post` (turn.ts), `notesForAgent`, `applyAliases` (journal.ts).
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

When the early text is not for the parser, the decision model (0.3 s) and then the first step of the agent run one after the other. Started together during the pause, they are ready or nearly so when it ends. They only ask: no tool runs and nothing on screen changes before the clip is handled.

1. turn.ts: `openTurn(text, notes, signal)` sends the first step of a turn and gives its response; `converse` builds its first step with the same code and takes an optional opening to use instead of asking. An opening that failed is asked again, once, as today.
2. New src/app/voice/ahead.ts: `prepareAhead(heard, state)` gives undefined when the text is noise, is known to the parser or a pick; else it starts `askDecision` and `openTurn` under one AbortController and keeps the text and `screenNow()`. `usable(ahead, text)` is true when the text and `screenNow()` are still the same. early.ts keeps it with the transcript, under the same `drop()`.
3. voice.ts: prepare only when no phrase is pending, no reply is being spoken and no tour runs. `handle` uses what was prepared when `usable`, else cancels it and asks as today. The opening is cancelled when the decision acts or ignores. Its AbortController becomes the one of the turn, so Esc and stop cancel it too.

Tests, in new tests/voice-ahead.test.ts, through the mocked mic: a question with an early copy makes one decision call and one first chat call, both before the clip, and is answered once; a decision that acts aborts the chat call, and the action runs once, after the clip; goesOn aborts both and the full phrase asks again; a known command prepares nothing; a screen changed between the early copy and the clip asks again; a chat opening that answers 502 is asked again and the answer arrives.

Skills: tests
Files: src/app/voice/ahead.ts+, src/app/voice/early.ts, src/app/voice/turn.ts, src/app/voice/voice.ts, tests/voice-ahead.test.ts+
