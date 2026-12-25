# 518-06: no lost first syllable, and a pause the user can set

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/voice/mic.ts, src/app/settings.ts (every voiceSensitivity line and VoiceSensitivity), src/app/hud/Settings.tsx (lines 195-215), src/app/voice/voice.ts (the openMic call).
Verify: `run typecheck` and `run test` on tests/voice-takes.test.ts and tests/voice-noise.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): in silence mic.ts stops the recorder every IDLE_CUT_MS (1500) and starts another. A word that begins at that moment loses its first syllable. The end-of-speech silence is fixed (`END_SILENCE_MS = 600`) and cuts people who pause while thinking.

1. New src/app/voice/takes.ts, pure: `IDLE_CUT_MS = 1500`, `OVERLAP_MS = 500`, `PAUSE_MS = { quick: 600, normal: 900, long: 1400 } as const`, `type VoicePause = keyof typeof PAUSE_MS`, and `idleStep(now: number, currentAt: number, nextAt: number | undefined, speaking: boolean): 'keep' | 'open' | 'swap' | 'drop'`:
   - speaking: 'drop' when nextAt is defined (the older recorder holds the start of the word), else 'keep';
   - not speaking, no next: 'open' when now - currentAt > IDLE_CUT_MS, else 'keep';
   - not speaking, next open: 'swap' when now - nextAt >= OVERLAP_MS, else 'keep'.
2. src/app/voice/mic.ts: use idleStep each tick in place of the `else if (!speaking && now - current.clip.at > IDLE_CUT_MS) cut(false)` branch. 'open' starts a second recorder (record()) beside the current one; 'swap' discards the current one and makes the second current; 'drop' discards the second. A speech cut hands over the current recorder as now and first discards a second one if open. close() also stops the second one. A discarded recorder has keep false and is stopped only when not inactive. openMic takes a third parameter `pause: () => VoicePause = () => 'normal'`, read at each tick: PAUSE_MS[pause()] replaces END_SILENCE_MS. Update the header comment: the pause is a setting, and in silence two recorders overlap for half a second.
3. src/app/settings.ts: preference `voicePause: VoicePause`, default 'normal', declared, loaded, saved and reset exactly where voiceSensitivity is. src/app/voice/voice.ts passes `() => usePrefs.getState().voicePause` to openMic. src/app/hud/Settings.tsx: under "Microphone sensitivity", a Row label "End-of-speech pause", hint "How long a silence ends what you are saying. Quick: short commands. Long: if you are cut off while you think.", a Seg<VoicePause> with ['quick', 'Quick'], ['normal', 'Normal'], ['long', 'Long'].

New test file tests/voice-takes.test.ts:
- each idleStep outcome above, at the exact limits (1500 keeps, 1501 opens, 499 keeps, 500 swaps);
- a simulation in 40 ms ticks with speech starting at every tick from 0 to 5000 ms: the recorder kept when speech starts always began at least OVERLAP_MS before it, except in the first OVERLAP_MS of the session.

Skills: tests

Files: src/app/voice/takes.ts+, src/app/voice/mic.ts, src/app/settings.ts, src/app/voice/voice.ts, src/app/hud/Settings.tsx, tests/voice-takes.test.ts+
