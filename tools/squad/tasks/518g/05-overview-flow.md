# 518g-05: the general tour flows without silences when the user can talk over it

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines (tour.ts may stay a little over if it already is); never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/tour.ts (the overview loop, TourDeps), src/app/voice/agent.ts (say, playNext, spokenText, isEcho), src/app/voice/voice.ts (tourDeps, "interrupting"), src/app/voice/duplex.ts (isEcho), tests/voice-tour-overview.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-overview-flow.test.ts, tests/voice-agent.test.ts, tests/voice-interrupt-wire.test.ts, tests/voice-hold.test.ts and every tests/voice-tour*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): measured live, each layer of the general tour takes about 13 s, 4 of them silent: the pause where the mic could hear a command, then the synthesis of the next sentence. Talking over a reply now stops it at once, so that pause is only needed when interrupting is off.

1. TourDeps gets an optional `interruptible?: () => boolean`; voice.ts passes "interrupting" (setting on and interrupter enabled).
2. Overview tour, spoken, with interruptible() true: the intro and the sentences of all the remaining layers are queued in one go, each sentence's onPlay doing what it does today (focusLayer, select(undefined), caption, t.at), then one drained(). keepAlive runs as each sentence starts to play. Otherwise (interruptible false or missing, captions only, silent) it works as today. next / previous / details / stop work the same in both.
3. agent.ts isEcho: compare the clip only with the last two sentences that started to play, not with the whole reply: against nine sentences a real question shares most of its words and would be dropped as an echo. newReply() and stopSpeaking() keep them until the next sentence plays, because a clip may arrive just after a stop.

4. narrate-tower.ts: the intro took 20 s to say. In the system message `intro: one or two short sentences on what the whole system does and for whom, not how many layers it has.` becomes `intro: one spoken sentence of at most 20 words on what the whole system does and for whom, not how many layers it has.`, and `one spoken sentence of at most 25 words` becomes `one spoken sentence of at most 18 words`. The tool descriptions say the same: 'One spoken sentence, at most 20 words, on what the whole system does.' and 'One spoken sentence, at most 18 words, on what the layer is for.'

Items 1 to 4 and the new test file are already done in the working tree: keep that work. What is left:

5. tests/voice-agent.test.ts, "counts for the echo filter: its own words are not the user" fails because the echo filter now knows only sentences that started to play. Keep what the test checks (the acknowledgement's words are an echo), and let its fake audio start playing before the check. Do not weaken it.
6. voice.ts listen(), seen in the real app: stopping the speech resolves the tour's drained(), so a flowing tour that is interrupted believes it is over: it shows "Tour finished", moves the view back to the whole tower, and is gone when "avanti" is handled.
   - 'interrupt' and 'stop' over a reply while isTouring(): call stopTour() BEFORE cutReply().
   - a tour command over a reply: do not call stopSpeaking() and do not settle in listen(). Return it with `settleAfter: true`; the queue calls interrupter.settle('real') once handle() is done (in a finally). The reply stays held meanwhile, and tourControl() restarts the speech itself.
   Add to tests/voice-interrupt-wire.test.ts, with a real tour on examples/dev-squad: a question over a general tour never captions 'Tour finished' and leaves the focused layer where it was until the answer moves it; "avanti" over it goes to the next layer and the tour is still running.

New test file tests/voice-overview-flow.test.ts: with interruptible the intro and every layer's sentence are said before the first drained() resolves, and layers follow onPlay; without it, one drained() per layer as before; 'next' in the flowing tour restarts from the layer that was playing plus one; isEcho is true for words of the sentence playing, false for words said only by a sentence three back.

Skills: tests

Files: src/app/voice/narrate-tower.ts, tests/voice-narrate-tower.test.ts (optional), src/app/voice/tour.ts, src/app/voice/agent.ts, src/app/voice/voice.ts, tests/voice-overview-flow.test.ts+, tests/voice-tour-overview.test.ts (optional), tests/voice-agent.test.ts, tests/voice-interrupt-wire.test.ts
