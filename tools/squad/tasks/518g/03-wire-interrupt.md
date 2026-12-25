# 518g-03: the upload in its own file, and the interrupter resumes after "ok"

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/transcribe.ts, src/app/voice/voice.ts (lines 195-330 and the end), src/app/voice/interrupt.ts, tests/voice-interrupt.test.ts, src/app/voice/agent.ts (newReply, stopSpeaking, held).
Verify: `run typecheck` and `run test` on tests/voice-interrupt.test.ts, tests/voice-hold.test.ts, tests/voice-tour-bargein.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): settings.ts, Settings.tsx and transcribe.ts are already done in the working tree: keep them. This step only finishes the move; the next one wires the interruption.

1. voice.ts: delete its own base64 and the fetch inside `transcribe`; import `{ transcribe as upload } from './transcribe'` and use `const out = await upload(audio, format)`. Same order of checks as now (session, then text). Drop VOICE_HEADER there if unused. Replace the two `voiceBargeIn` by `voiceInterrupt`.
2. interrupt.ts has a bug: settle() resumes only when `!deps.speaking()`, but deps.speaking() is the REPLY, which stays active while held, so after "ok" the reply never goes on. The machine must track the USER: `let userSpeaking = false`, true in voice(), false in speechEnd() and reset(). In settle(): with clips left, or while userSpeaking, do nothing more; otherwise release(), whatever the verdict. speechEnd() does nothing when voice() did not run since the last release. A verdict that arrives while the user is speaking again leaves the hold to the next utterance.
3. agent.ts newReply(): a hold survives it (the user is talking again while the turn before starts): keep `held` across its stopSpeaking() call. stopSpeaking() alone still ends the hold.

Tests: in tests/voice-interrupt.test.ts make the fake `speaking` return true through the whole hold, as in the app, and check that 'ignore' and 'nothing' resume, that a verdict during a second utterance does not, and that the second verdict does. In tests/voice-hold.test.ts add: held, newReply(), say(): nothing plays until resumeSpeaking().

Skills: tests

Files: src/app/voice/voice.ts, src/app/voice/interrupt.ts, src/app/voice/agent.ts, src/app/voice/transcribe.ts+, src/app/settings.ts, src/app/hud/Settings.tsx, tests/voice-interrupt.test.ts, tests/voice-hold.test.ts
