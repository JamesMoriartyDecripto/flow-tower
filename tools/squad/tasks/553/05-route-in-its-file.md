# 553-05: reading a phrase has its own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/voice.ts lines 78-100, 136-146 and 318-385, src/app/voice/decide.ts lines 140-160, src/app/voice/pick.ts, src/app/voice/journal.ts (`applyAliases`).
Reuse: `parseCommand`, `isFixed` (commands.ts), `pickOf` (pick.ts), `wantsAgent` (agent.ts), `decide`, `decideTrace` (decide.ts). They stay where they are.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The next step must read a phrase before it ends exactly as `handle` reads it after. So the reading is one piece, without effects, that both can call. voice.ts is over 400 lines too.

1. New src/app/voice/route.ts, with no import from voice.ts: `parseNow(text, options)` moved from voice.ts (the pending options are a parameter); `routeOf(text, { agent, options })` that says whether the phrase is a pick, goes to the parser or goes past it (the conditions of voice.ts:344-347); `askDecision(text, decideAt, signal?)` that asks the decision model about what is on screen, the open job or the tower, or gives undefined when there is nothing to ask about (voice.ts:355-360).
2. voice.ts uses them; its behaviour does not change.

Tests, in new tests/voice-route.test.ts: "chiudi il file" goes to the parser with an agent set; "che cosa fa il triage?" goes past it; "il primo" with pending options is a pick, without them it is not; without an agent everything goes to the parser.

Skills: tests
Files: src/app/voice/route.ts+, src/app/voice/voice.ts, tests/voice-route.test.ts+
