# 529 06b: the page asks the decision model in Trace

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/core/{voice-intents,voice-trace-intents}.ts, src/app/voice/decide.ts, src/app/voice/voice.ts lines 321-375, src/server/voice.ts lines 158-180 and 236-250, src/app/voice/{toolset,trace-commands}.ts, tests/voice-decide.test.ts, tests/voice-decide-route.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): between the fixed phrases and the voice agent there is a fast decision model, but its choices are only the tower's.


The core and the server are done. Edit in small calls, one file at a time, and do not stop before the tests are written.

1. decide.ts: `decideTrace(text, job, threshold, signal)` with the same time limit, thresholds, last reply and logging as decide (share the request, do not copy it), and `toTraceAction(decision, job)`: the TraceVoice ops, `{ kind: 'trace'; op: 'phase'; index }` and `{ kind: 'trace'; op: 'only_role'; role }` added to TraceVoice and run by actions.ts; a phase or role that does not exist gives nothing.
2. voice.ts handle: in Trace or Analysis with a job open, decideTrace instead of decide; the rest of the flow stays one path.
3. Tests in tests/voice-trace-decide.test.ts: a sure go_to_phase runs without the agent; an unsure one goes to the agent; ask_agent goes to the agent; a phase or a role that does not exist does nothing; the request carries `space: 'trace'`.

Files: src/app/voice/decide.ts, src/app/voice/voice.ts, src/app/voice/trace-commands.ts, src/app/voice/actions.ts, tests/voice-trace-decide.test.ts+, tests/voice-decide.test.ts (optional), src/app/voice/commands.ts (optional)
