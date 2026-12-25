# 518g-03: talking over a reply stops it at once

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/voice.ts (start, transcribe, handle, hush, stop), src/app/voice/interrupt.ts, src/app/voice/duplex.ts, src/app/voice/agent.ts (holdSpeaking, resumeSpeaking), src/app/settings.ts and src/app/hud/Settings.tsx (voiceBargeIn), tests/voice-tour-bargein.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-interrupt-wire.test.ts and every tests/voice-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the pieces of the two steps before are not used yet, and "Interrupt by voice" is off by default.

1. settings: replace voiceBargeIn by `voiceInterrupt: boolean`, default true (a new key: the old saved value is not read). Settings row, same label "Interrupt by voice", hint: 'On: start talking and the reply stops at once; a cough or “ok” lets it go on. If the speakers reach the microphone it turns itself off for that session. Off: the microphone ignores what it hears while a reply is spoken. V, Esc and ✕ always stop it.'
2. voice.ts is over 400 lines: move the upload (base64, the POST to /api/voice and reading its answer) to a new src/app/voice/transcribe.ts, a function returning { text, ms, cost, language } or throwing, and bring voice.ts under 420 lines.
3. voice.ts wiring. "Interrupting" = voiceInterrupt && interrupter.enabled(). One interrupter: hold = holdSpeaking, resume = resumeSpeaking, speaking = isSpeaking, tooNoisy = flash('The speakers reach the microphone, so talking over a reply is off for now: lower the volume or use headphones. Esc stops a reply.'). reset() in start(), and in stop().
   - mic events: voice() → interrupter.voice() when interrupting; speaking(false) → speechEnd(); clip → clip(). Everywhere voiceBargeIn was read, use "interrupting".
   - The upload starts at once, NOT after the queue: today a clip waits for the turn before it to finish. Only handle() stays in the queue, in the order of the clips.
   - As soon as a text arrives: stripNoise; empty, echo or hallucination → settle('nothing') and drop. If the clip was recorded over a reply (playedDuring(at, 0)) or a reply is speaking or held now: a tour command stops the speech and is handled; else bargeIn(): 'ignore' → settle('ignore') and drop; 'stop' → stop the reply (and the tour), caption 'Stopped', settle('real'), not handled, no answer; 'interrupt' → stop the reply, settle('real'), then handle.
   - "Stop the reply" is what hush() does for a turn: with turnNow set, muted = true and turnAbort.abort(), so an answer still being written ends and frees the queue; without it, interrupted(). Share one function between hush() and this. A turn that has said nothing yet and is not speaking is not aborted: the new words wait in the queue, as today.
   - A failed upload settles 'ignore' and shows the error as today.

New test file tests/voice-interrupt-wire.test.ts (fake openMic through vi.mock, stubbed fetch, fake Audio): voice() during a reply pauses it before any upload answers; a real sentence stops the reply, aborts a turn still streaming and is handled; "ok" resumes the same sentence; "no aspetta  Grazie." stops with the caption 'Stopped' and sends no chat request; an echo resumes; with voiceInterrupt off nothing is held and the clip over a reply is dropped, as before.

Skills: tests

Files: src/app/voice/voice.ts, src/app/voice/transcribe.ts+, src/app/settings.ts, src/app/hud/Settings.tsx, src/app/voice/duplex.ts, tests/voice-interrupt-wire.test.ts+, tests/voice-tour-bargein.test.ts (optional), tests/voice-duplex.test.ts (optional)
