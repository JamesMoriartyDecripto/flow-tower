# 518f-02: the tour can explain the tower in general, one sentence per layer

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/tour.ts (all), src/app/voice/narrate-tower.ts, src/app/voice/voice.ts (tourDeps), src/app/voice/commands.ts (the 'tour' action type), src/app/voice/actions.ts (the 'tour' case), tests/voice-tour-select.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-tour-overview.test.ts and every tests/voice-tour*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): "explain this tower briefly, layer after layer, no need to explain the nodes" walked every node.

1. tour.ts is about 370 lines: first move the timing helpers (abortError, until, pause, readTime) to src/app/voice/tour-time.ts, unchanged.
2. The VoiceAction 'tour' gets `overview?: true`; actions.ts passes it; startTour gets it as an optional last parameter. Without it nothing changes: the tests and the node by node tour stay as they are.
3. TourDeps gets `narrateTower: typeof narrateTower`; voice.ts tourDeps passes it. The narration is asked once per tour with t.life.signal and kept.
4. An overview tour:
   - start: resetView() and select(undefined), so the whole tower is on screen; return caption `Overview · <tower name> · <n> layers`.
   - say the intro (its onPlay captions it), queued together with layer 1's sentence, no pause between them. When a layer's sentence starts to play: focusLayer(i), select(undefined), caption `Layer i of n · <sentence>`, and t.at = i. No node is ever selected or hovered.
   - after each layer: drained(), then a pause of TAIL_MS + 800 (the node by node tour keeps TAIL_MS + 1500), with the same wait while busy().
   - speech off, or nothing played: the same texts as captions, each for its reading time, moving the same way (same `silent` rule as today).
   - end: resetView(), select(undefined), caption 'Tour finished'.
   - next / previous: continue the overview from the neighbouring layer, without the intro. details: this layer node by node, every node, as today, then the overview goes on from the next layer.
   - keepAlive before each sentence; the 'stop', Esc and leaving-the-tower rules are unchanged.

New test file tests/voice-tour-overview.test.ts (fakes as in tests/voice-tour-select.test.ts plus narrateTower): one narrateTower call and no narrate call; intro then one sentence per layer, in order; the focused layer when each sentence plays; selected and hovered stay undefined; the end shows the whole tower; next and previous do not say the intro again nor ask again; details asks narrate with details true for that layer and then goes on with the next layer's sentence; captions-only mode moves through the layers; stopTour in the middle leaves the layer focused and nothing moves later.

Skills: tests

Files: src/app/voice/tour.ts, src/app/voice/tour-time.ts+, src/app/voice/voice.ts, src/app/voice/commands.ts, src/app/voice/actions.ts, tests/voice-tour-overview.test.ts+, tests/voice-tour.test.ts (optional), tests/voice-tour-cache.test.ts (optional), tests/voice-tour-fixes.test.ts (optional), tests/voice-tour-silent.test.ts (optional), tests/voice-tour-select.test.ts (optional), tests/voice-tour-stop.test.ts (optional), tests/voice-tour-fallthrough.test.ts (optional), tests/voice-tour-commands.test.ts (optional)
