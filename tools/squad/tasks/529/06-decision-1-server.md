# 529 06a: the questions of the decision model in Trace

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/core/voice-intents.ts, src/app/voice/decide.ts, src/app/voice/voice.ts lines 321-375, src/server/voice.ts lines 158-180 and 236-250, src/app/voice/{toolset,trace-commands}.ts, tests/voice-decide.test.ts, tests/voice-decide-route.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): between the fixed phrases and the voice agent there is a fast decision model, but its choices are only the tower's.


Most of this is already in the working tree: read those files first, keep what is right, and add what is missing (`traceTargetsOf` and its tests are).

1. New src/core/voice-trace-intents.ts: `TRACE_INTENTS` with a one-line description each: go_to_phase, only_role, all_roles, next, previous, next_phase, previous_phase, next_problem, replay, pause, whole_job, back, open_trace, open_analysis, open_tower, library, mic_off, ask_agent (a question, a figure, a comparison, an explanation, one event or text by description, a request with several parts), ignore. `traceTargetsOf(job)`: none, `phase_<n>` as `Phase <n>: <name>, <phaseLine-like counts>`, `role_<name>` as `Role "<name>"`; at most MAX_TARGETS. src/core must not import src/app.
2. voice-intents.ts: decisionQuestions and readDecision take an optional last argument `space: 'tower' | 'trace'`, default tower, which picks the intents and the sentence that describes the app: in trace, the state is about one recorded job shown as phases, runs and roles over a time bar. A tower call gives exactly the questions it gives now. go_to_phase and only_role need both probabilities, as go_to_layer does.
3. server: `/decide` accepts an optional `space`, tower or trace; another value is a 400.
4. Tests: in tests/voice-trace-intents.test.ts, traceTargetsOf on a small job (names, counts, the limit), and readDecision for trace: a go_to_phase with one weak probability is not sure. In the route test: the trace intents reach the model, and a bad `space` is a 400.

Files: src/core/voice-trace-intents.ts+, src/core/voice-intents.ts, src/server/voice.ts, tests/voice-trace-intents.test.ts+, tests/voice-decide-route.test.ts
