# 518g-04: talking over a reply stops it at once

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/voice.ts (hush, start, stop, transcribe), src/app/voice/interrupt.ts, src/app/voice/duplex.ts (keepClip, playedDuring, bargeIn), src/app/voice/agent.ts (holdSpeaking, resumeSpeaking, isSpeaking), src/app/voice/noise.ts (stripNoise), tests/voice-speech-hooks.test.ts (fake Audio).
Verify: `run typecheck` and `run test` on tests/voice-interrupt-wire.test.ts, tests/voice-tour-bargein.test.ts and tests/voice-agent.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the mic, the player and the rules are ready; voice.ts does not use them yet. Only voice.ts changes.

1. One interrupter at module level: `createInterrupter({ hold: holdSpeaking, resume: resumeSpeaking, speaking: isSpeaking, tooNoisy: () => flash('The speakers reach the microphone, so talking over a reply is off for now: lower the volume or use headphones. Esc stops a reply.') })` and `const interrupting = () => usePrefs.getState().voiceInterrupt && interrupter.enabled()`. interrupter.reset() in start() (fresh session) and in stop().
2. `cutReply()`, taken from hush(), used by both: `stopSpeaking()`; with a turnNow: `muted = true; turnAbort.abort()`; without one: `interrupted()`.
3. openMic events: `voice: () => { if (interrupting()) interrupter.voice(); }`; in `speaking`, use interrupting() for the old setting, and call interrupter.speechEnd() when `on` is false; in `clip`, keepClip(at, interrupting()), and for a kept clip call interrupter.clip() before the upload.
4. The upload starts at once instead of waiting in the queue; only what comes after the text is queued. In `clip`: `const text = listen(audio, format, mine, at)` (a promise of { text, out } or undefined, never rejecting) and `queue = queue.then(async () => { const got = await text; if (got) await handle(got.text, mine, ...) })` with the same pending / status bookkeeping as today.
5. `listen()` replaces transcribe(). It uploads, then as soon as the text is there:
   - session changed: undefined.
   - `text = stripNoise(out.text)`; empty, isEcho or isHallucination: interrupter.settle('nothing'), undefined. The other-alphabet hint stays.
   - over a reply = playedDuring(at, 0) || (isSpeaking() && interrupting()). When over a reply: a tour command (as today) → stopSpeaking(), settle('real'), returned. Else bargeIn(text): 'ignore' → settle('ignore'), undefined; 'stop' → cutReply(), stopTour(), caption `did: 'Stopped'`, settle('real'), undefined; 'interrupt' → cutReply(), settle('real'), returned.
   - not over a reply: settle('real'), returned.
   - an error: settle('ignore'), flash as today, undefined.
   A turn that is still being written and has not spoken (isSpeaking() false) is not cut: the new words wait in the queue, as today.

New test file tests/voice-interrupt-wire.test.ts (vi.mock of '../src/app/voice/mic' so the test holds the MicEvents; stubbed fetch answering /api/voice, /api/voice/chat and /api/voice/speak; fake Audio): voice() during a reply pauses the audio before any upload answers; a real sentence then cuts the reply and is handled; "ok" resumes the same audio; "no aspetta  Grazie." gives the caption 'Stopped' and no chat request; an echo resumes; with voiceInterrupt false, voice() pauses nothing and a clip over the reply is not uploaded.

Skills: tests

Files: src/app/voice/voice.ts, tests/voice-interrupt-wire.test.ts+, tests/voice-tour-bargein.test.ts (optional)
