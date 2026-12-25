# 518i-01: the general tour's speaking code in its own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; no existing test changes. This is a pure move: no behaviour, text, order of calls or timing changes. Move the doc comments with their code.
Read src/app/voice/tour.ts, src/app/voice/tour-time.ts, src/app/voice/narrate-tower.ts.
Verify: `run typecheck` and `run test` on every tests/voice-tour*.test.ts and tests/voice-overview-flow.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): tour.ts is 441 lines, over the 400-line guide.

1. New src/app/voice/tour-overview.ts takes from tour.ts, unchanged: showLayer, captionOverview, speakOverview, speakFlowing. Export speakOverview and speakFlowing only.
2. `settle` moves to tour-time.ts, exported, its first parameter typed `{ busy(): boolean }`; tour.ts and tour-overview.ts import it.
3. tour.ts exports the Tour interface; tour-overview.ts imports it with `import type`, so there is no runtime import cycle. walkOverview stays in tour.ts (it calls walk). Remove the imports tour.ts no longer uses.

Files: src/app/voice/tour-overview.ts+, src/app/voice/tour-time.ts, src/app/voice/tour.ts
