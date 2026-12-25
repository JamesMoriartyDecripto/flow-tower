# 518g-01: the mic reports a voice within a quarter of a second, and the player can hold a reply

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/mic.ts (the tick), src/app/voice/takes.ts, src/app/voice/agent.ts (playNext, say, stopSpeaking, enqueueReady), src/app/voice/duplex.ts, tests/voice-takes.test.ts, tests/voice-speech-hooks.test.ts (fake Audio).
Verify: `run typecheck` and `run test` on tests/voice-hold.test.ts, tests/voice-takes.test.ts, tests/voice-speech-hooks.test.ts and tests/voice-agent.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): when the user talks over a reply it must stop at once. Today it goes on until the clip is cut and transcribed, about 2 s later.

1. takes.ts, pure: `ONSET_TICKS = 4`, `ONSET_WINDOW = 6` and `onset(recent: boolean[]): boolean`, true when at least ONSET_TICKS of the last ONSET_WINDOW ticks were loud (160 ms of voice in 240 ms: a click or a key press is shorter).
2. mic.ts: MicEvents gets an optional `voice?(): void` (voice.ts passes it in a later step, so it must be optional now), called once per utterance, at the first tick where onset() is true while speaking. The clip rules do not change.
3. agent.ts:
   - `holdSpeaking()`: the sentence playing is paused at once (its 'audible' span closed with playbackOff(now, 'audible')); no other sentence, the acknowledgement included, starts while held. The reply stays active (isSpeaking() stays true, drained() does not resolve). Safe to call twice, or with nothing playing: then the next sentence waits.
   - `resumeSpeaking()`: ends the hold; the paused sentence goes back 300 ms (never below 0) and plays on, with its 'audible' span reopened and its onPlay NOT called again; a waiting sentence starts.
   - stopSpeaking() also ends the hold. A paused sentence that was stopped never plays again; a rejected play() on resume moves to the next sentence.

All of this except the optional `voice` is already done in the working tree: keep that work and only finish it.

New test file tests/voice-hold.test.ts (the fake Audio of tests/voice-speech-hooks.test.ts plus currentTime): hold pauses at once and keeps isSpeaking(); resume goes back 300 ms and onPlay ran once; a sentence said while held starts only on resume; stopSpeaking while held ends it, and the next reply plays normally; drained() waits through a hold; onset() with 3 loud ticks is false, with 4 of 6 true.

Skills: tests

Files: src/app/voice/mic.ts, src/app/voice/takes.ts, src/app/voice/agent.ts, tests/voice-hold.test.ts+, tests/voice-takes.test.ts (optional)
