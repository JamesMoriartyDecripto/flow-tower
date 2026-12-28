# 553-02: the microphone hands over an early copy of the phrase

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/mic.ts, src/app/voice/takes.ts, tests/voice-takes.test.ts.
Reuse: `onset` and `idleStep` (src/app/voice/takes.ts:14, :22) are the pattern: the decision is a pure function in takes.ts, mic.ts only applies it. `rec.requestData()` of MediaRecorder gives the audio so far through `ondataavailable` and goes on recording; the chunks from the first one on are a playable file.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Today nothing starts before the pause that ends a phrase (0.9 s by default). With an early copy after 0.3 s of silence, the text can be ready when the pause ends.

1. takes.ts: `EARLY_MS = 300` and a pure function that says, at one tick, what to do with the early copy: `send` it (speaking, not sent yet, silence longer than EARLY_MS, and the speech so far at least MIN_SPEECH_MS), `drop` it (sent, and this tick is loud: the user goes on), or `keep`. After a drop, a new silence sends a new copy. MIN_SPEECH_MS moves to takes.ts; mic.ts imports it.
2. mic.ts: two optional events in MicEvents. `early(audio, format, at)`: the phrase so far, with the same meaning of `at` as in `clip`. `goesOn()`: the user went on, so the last early copy is not the whole phrase. On `send`, call `requestData()` on the current recorder and hand over all its chunks so far; if the user went on before the data came, hand over nothing. On `drop`, call `goesOn`. The clip cut at the end holds the whole phrase as today. The blob and its format are built in one place for both.

Tests, in tests/voice-takes.test.ts, for the pure function: nothing at 300 ms of silence, send just after; no copy of 160 ms of speech; one copy per silence; a loud tick after a copy drops it, and the next silence sends again.

Skills: tests
Files: src/app/voice/takes.ts, src/app/voice/mic.ts, tests/voice-takes.test.ts
