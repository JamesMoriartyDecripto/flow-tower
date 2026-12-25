# 518i-02: judging a clip in its own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; no existing test changes. This is a pure move: no behaviour, text, order of calls or timing changes. Move the doc comments with their code.
Read src/app/voice/voice.ts (listen, start, stop, parseNow, cutReply, flash, interrupter, languageHinted), src/app/voice/transcribe.ts, src/app/voice/interrupt.ts, tests/voice-interrupt-wire.test.ts.
Verify: `run typecheck` and `run test` on every tests/voice-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): voice.ts is 468 lines, over the 400-line guide.

1. New src/app/voice/listen.ts takes `listen()` from voice.ts. It must not import voice.ts. What it needs from the session comes in a `ListenDeps` object: `live(): boolean` (the session that recorded the clip is still the current one), `interrupting(): boolean`, `settle(verdict: Verdict): void` (the interrupter's; Verdict from interrupt.ts), `parse(text): VoiceAction | undefined` (parseNow), `cutReply(): void`, `stopped(): void` (sets the caption 'Stopped'), `flash(message): void`, `hintLanguage(): void` (shows the pick-your-language hint, once per session: the flag and its text stay in voice.ts).
   Signature: `listen(audio: Blob, format: string, at: Recorded, deps: ListenDeps): Promise<Heard | undefined>` with `export interface Heard { text: string; out: Transcript; settleAfter?: true }`. The Heard interface that voice.ts already has is another thing: name the new one `Judged` instead.
2. voice.ts builds the deps for each clip (live compares `mine` with `session`) and calls it. The order of the checks and settle calls stays exactly the same. Remove the imports voice.ts no longer uses.
3. voice.ts has two doc comments in a row above `handle`: the one starting "Questions go to the agent" belongs to handle(), so move the Heard interface with its own comment above it.

Files: src/app/voice/listen.ts+, src/app/voice/voice.ts
