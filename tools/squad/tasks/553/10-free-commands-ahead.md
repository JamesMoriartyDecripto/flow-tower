# 553-10: a phrase the parser does not know is prepared too

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/ahead.ts, src/app/voice/route.ts, src/app/voice/voice.ts (`handle`), tests/voice-ahead.test.ts.
Reuse: `routeOf` and `parseNow` (route.ts); `parseNow` gives `{ kind: 'unknown' }` for a phrase the parser does not know.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`routeOf` gives "parser" for every phrase that is not a question, and `handle` goes on to the decision model and the agent when the parser does not understand it. `prepareAhead` stops at "parser", so "voglio vedere la parte dei controlli" is not prepared, and `handle` cancels what was prepared before it knows whether the parser understood.

1. ahead.ts: a phrase on the route "parser" is prepared too when `parseNow` does not know it. A pick and a phrase the parser knows prepare nothing, as now.
2. voice.ts: on the route "parser" or "pick", what was prepared is cancelled only when the phrase ends there; when `handle` goes on, it is used.

Tests, in tests/voice-ahead.test.ts: "voglio vedere la parte dei controlli" with an early copy makes one decision call and one chat call, before the clip, and is answered once; "vai al livello 2" prepares nothing and runs once, after the clip.

Skills: tests
Files: src/app/voice/ahead.ts, src/app/voice/voice.ts, tests/voice-ahead.test.ts
