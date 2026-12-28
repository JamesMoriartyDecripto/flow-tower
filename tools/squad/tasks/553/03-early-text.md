# 553-03: the text of the early copy is used when the phrase ends there

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/voice.ts lines 195-290, src/app/voice/listen.ts, src/app/voice/transcribe.ts, src/app/voice/duplex.ts lines 40-56, tests/voice-interrupt-wire.test.ts lines 1-90.
Reuse: `transcribe` (src/app/voice/transcribe.ts:16), `keepClip` (duplex.ts:53), `listen` (listen.ts:27), the events `early` and `goesOn` of MicEvents (step 02). The fakes of tests/voice-interrupt-wire.test.ts are the pattern for the new test file.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

An early copy followed only by silence has the same words as the whole clip: its text serves for the clip, with no second upload. Nothing is run before the clip is cut.

1. New src/app/voice/early.ts: `createEarly()` keeps at most one early transcription. `start(audio, format)` begins it, `drop()` cancels its request and forgets it, `take(audio, format)` gives the transcript of the finished clip once: the early one when there is one, else an upload of the clip; an early one that failed is replaced by an upload of the clip. `transcribe` takes an optional AbortSignal. A dropped or failed early request leaves no unhandled rejection.
2. voice.ts: `early` starts it, under the same `mine !== session` and `keepClip(at, interrupting())` conditions as a clip; `goesOn`, a clip that is not kept, start() and stop() drop it; `listen` receives the transcript promise from `take` instead of uploading by itself.

Tests, in new tests/voice-early.test.ts, through the mocked mic: early then clip makes one upload and runs the command once, only after the clip; early, goesOn, clip makes two uploads and handles only the text of the second ("il prossimo", then "il prossimo livello"); an early upload that answers 502 is followed by an upload of the clip, whose text is handled, with no error shown; an early copy over a reply with Interrupt by voice off uploads nothing; stop() after an early copy handles nothing.

Skills: tests
Files: src/app/voice/early.ts+, src/app/voice/transcribe.ts, src/app/voice/listen.ts, src/app/voice/voice.ts, tests/voice-early.test.ts+
