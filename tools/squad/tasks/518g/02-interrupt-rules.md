# 518g-02: who interrupts a reply, as pure rules and a small state machine

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/duplex.ts (bargeIn, isEcho), src/app/voice/noise.ts (HALLUCINATIONS, isHallucination), tests/voice-duplex.test.ts, tests/voice-noise.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-interrupt.test.ts, tests/voice-duplex.test.ts and tests/voice-noise.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): from real use. "No.", "wait" and "no, wait" over a reply were ignored or answered ("You're welcome, I'm here"). Whisper also adds "Grazie." before or after real words, from the silence around them.

1. noise.ts `stripNoise(text)`: removes a first and a last sentence that is a hallucination by itself, when other words remain ("Grazie.  ok mi spieghi questa torre" → "ok mi spieghi questa torre"; "no aspetta  Grazie." → "no aspetta"). Sentences end at . ! ? or at two spaces. A text that is only noise is returned as it is, for isHallucination.
2. duplex.ts bargeIn(transcript), compared without case, accents and punctuation:
   - 'stop': the whole utterance, at most 4 words, is made only of stop or wait words: stop, basta, ferma, fermati, zitto, silenzio, aspetta, aspetti, attendi, un attimo, un momento, scusa, enough, quiet, shut up, wait, hold on, one moment; "no", "ok", "pero", "but" may stand next to them. "stop, vai al livello due" is not: it is 'interrupt'.
   - 'ignore': only listening words: ok, okay, si, mhm, mm, ah, eh, uh, certo, bene, va bene, capito, perfetto, yes, yeah, right, sure, grazie, thanks (repeats included).
   - 'interrupt': anything else, even one word ("no").
3. New src/app/voice/interrupt.ts, pure, no app imports: `createInterrupter(deps)` with deps { hold(), resume(), speaking(): boolean, tooNoisy(): void, now?(): number, later?(fn, ms): cancel } gives:
   - `voice()`: the mic heard a voice: hold(), always (a reply may be about to start). Remembers whether a reply was speaking.
   - `speechEnd()`: the utterance ended; when no clip() follows within 200 ms it was a click or a cough: treated as settle('nothing').
   - `clip()`: a clip is being transcribed; the hold lasts until every clip is settled.
   - `settle(verdict: 'real' | 'nothing' | 'ignore')`: with no clip left and nobody speaking, resume() for 'nothing' and 'ignore'; for 'real' the hold ends too, by resume() (the caller has already stopped the reply if it had to).
   - A 'nothing' that held a speaking reply is a false alarm. At the third within 60 s, the speakers are reaching the mic: tooNoisy() once, and `enabled()` is false until `reset()`; while disabled voice() does nothing.
   - `reset()`: a new listening session. Whatever happens, a hold never lasts more than 12 s (later()), then resume().

New test file tests/voice-interrupt.test.ts: the cases above for stripNoise and bargeIn; the machine with fake deps: hold on voice, resume on nothing and ignore, two clips wait for the second verdict, a click resumes after 200 ms, a new voice() before the verdict keeps the hold, three false alarms disable it and call tooNoisy once, false alarms with no reply speaking do not count, reset enables again, the 12 s limit.

Skills: tests

Files: src/app/voice/interrupt.ts+, src/app/voice/duplex.ts, src/app/voice/noise.ts, tests/voice-interrupt.test.ts+, tests/voice-duplex.test.ts (optional), tests/voice-noise.test.ts (optional)
