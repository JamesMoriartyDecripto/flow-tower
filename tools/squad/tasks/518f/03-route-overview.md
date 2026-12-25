# 518f-03: "explain the tower" is the general tour; "node by node" is the long one

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/core/voice-intents.ts (INTENTS), src/app/voice/decide.ts (toAction), src/app/voice/commands.ts (the guided tour phrases), tests/voice-tour-commands.test.ts, tests/voice-decide.test.ts, tests/voice-explain-intents.test.ts, e2e/voice-tour.spec.ts.
Verify: `run typecheck` and `run test` on tests/voice-tour-scope.test.ts, tests/voice-tour-commands.test.ts, tests/voice-decide.test.ts, tests/voice-decide-tour.test.ts and tests/voice-explain-intents.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. You cannot run e2e: the lead does.

Why (#518): real phrases ("explain this tower", "explain the layers of this tower", "briefly, layer after layer, not the nodes") all started the node by node tour. The texts below were measured on them: use them exactly.

1. voice-intents.ts: guided_tour: 'Explain or present the whole tower in general, or its layers one after the other, without going into every node'. New tour_every_node right after it: 'Explain the whole tower in full detail, node by node: only when the user asks for every node'.
2. decide.ts toAction: guided_tour adds `overview: true`; tour_every_node gives the tour action without it (same said and lang).
3. commands.ts: every phrase that starts a tour today adds `overview: true`. New whole phrases without it: Italian "(spiegami|raccontami) (la|questa|tutta la) torre nodo per nodo" (lang it), English "(explain|walk me through) (the|this|the whole) tower node by node" (lang en).
4. e2e/voice-tour.spec.ts: the three existing tests start with 'spiegami la torre nodo per nodo' instead of 'panoramica guidata' (titles too); nothing else in them changes. Add one test: 'panoramica guidata' with /api/voice/chat answering narrate_tower (intro 'Intro.', one 'Ok.' sentence per layer of the "Tower: {...}" line): the caption reaches 'Layer 2 of', focusedLayer follows, and the state's `selected` is undefined all along; 'stop' ends it.

New test file tests/voice-tour-scope.test.ts: the general phrases (panoramica guidata, spiegami la torre, fammi una panoramica della torre, guided tour, explain the tower) parse with overview true; the node by node phrases, in both languages, without it; toAction for guided_tour and tour_every_node.

Skills: tests

Files: src/core/voice-intents.ts, src/app/voice/decide.ts, src/app/voice/commands.ts, e2e/voice-tour.spec.ts, tests/voice-tour-scope.test.ts+, tests/voice-tour-commands.test.ts (optional), tests/voice-tour-language.test.ts (optional), tests/voice-decide.test.ts (optional), tests/voice-decide-tour.test.ts (optional), tests/voice-explain-intents.test.ts (optional)
