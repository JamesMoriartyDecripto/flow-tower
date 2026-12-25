# 518d-02: the guided tour selects each node while it explains it, and can walk one layer

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines (voice.ts is already over: add as little as possible there); never empty an existing test file, change only the assertions this task changes on purpose.
Read src/app/voice/tour.ts (all), src/app/voice/commands.ts (the 'tour' action type), src/app/voice/actions.ts (the 'tour' case, NOT_UNDERSTOOD), tests/voice-tour.test.ts, tests/voice-tour-cache.test.ts, tests/voice-tour-silent.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-tour-select.test.ts and every tests/voice-tour*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the tour only hovers the node it talks about, so the camera stays still and no panel opens. The maintainer wants to see each node selected while it is explained. "Explain this layer node by node" has no tour at all.

1. tour.ts: wherever a line lights its node (speakLayer onPlay, captionLayer), also `select(line.key)`; keep the hover. Wherever the intro or the rest starts to play or show, and at the start of each layer in walk(), `select(undefined)` (the spoken intro needs an onPlay for it; it must not count as a played line). When the tour ends by itself, `select(undefined)`. When the user stops it, the selection stays, so "explain this node" works right after.
2. VoiceAction 'tour': add `layer?: number | 'here'` (0-based index; 'here' = the focused layer, else the layer of the selected node). startTour takes it as an optional last parameter, resolves it BEFORE clearing the selection, and returns undefined when 'here' resolves to nothing or the index does not exist. actions.ts passes a.layer and returns NOT_UNDERSTOOD for undefined, so the agent takes the phrase.
3. A tour with a layer walks only that layer, in details mode (every node, part by part), then ends as usual. Next / previous move to the neighbouring layer and walk only that one, also in details mode. Return caption: `Layer 3 of 9 · <title> · node by node`.

New test file tests/voice-tour-select.test.ts (same fakes as tests/voice-tour.test.ts): each line selects its node, in order; the selection is empty when an intro plays and after the tour finishes; stopTour keeps the selected node; layer 2 walks only index 2 with details true and never asks another layer; 'here' uses the focused layer, then the selected node's layer, and gives undefined with neither; 'next' in a one-layer tour tells the next layer only; captions-only mode selects too.

Skills: tests

Files: src/app/voice/tour.ts, src/app/voice/commands.ts, src/app/voice/actions.ts, tests/voice-tour-select.test.ts+, tests/voice-tour.test.ts (optional), tests/voice-tour-cache.test.ts (optional), tests/voice-tour-silent.test.ts (optional)
