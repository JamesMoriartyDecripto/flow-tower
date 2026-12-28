# 553-04: the conversation turn has its own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/agent.ts lines 1-182 and 222-243, src/app/voice/decide.ts lines 1-12 and 155-175, src/app/voice/transcribe.ts, src/app/voice/journal.ts lines 15-25, src/app/voice/narrate.ts lines 180-195.
Reuse: nothing new is written; code moves.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

agent.ts (427 lines) holds two things: the conversation with the model and the player of spoken replies. The next step adds to the first. The header that proves a request comes from the page is written in five files.

1. Move the conversation (PROMPT to `forget`, lines 14-181, with its header comment) to new src/app/voice/turn.ts, unchanged. agent.ts keeps the player, `wantsAgent` and `isEcho`, with a header comment that says so. Every importer of `converse`, `forget`, `Turn` and `TurnEvents` imports from turn.ts; agent.ts does not re-export them. Tests change only their import.
2. New src/app/voice/request.ts exports the headers of a voice request once; agent.ts, turn.ts, transcribe.ts, decide.ts, journal.ts and narrate.ts use it.

Files: src/app/voice/turn.ts+, src/app/voice/request.ts+, src/app/voice/agent.ts, src/app/voice/voice.ts, src/app/voice/transcribe.ts, src/app/voice/decide.ts, src/app/voice/journal.ts, src/app/voice/narrate.ts, src/app/App.tsx, src/app/mountApp.tsx, tests/voice-answer.test.ts, tests/voice-trace-agent.test.ts, tests/voice-misheard.test.ts, tests/voice-agent.test.ts (optional), tests/voice-overview-flow.test.ts (optional)
