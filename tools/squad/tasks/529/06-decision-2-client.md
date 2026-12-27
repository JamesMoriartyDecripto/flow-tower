# 529 06b: the page asks the decision model in Trace

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions. Every new test must fail without the change.
Read src/app/voice/voice.ts lines 1-60 and 321-375, src/app/voice/decide.ts, src/app/voice/actions.ts lines 1-30 and 130-152, src/core/voice-trace-intents.ts, src/core/voice-intents.ts lines 34-90, tests/voice-trace-decide.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/voice-trace-decide.test.ts, tests/voice-trace-intents.test.ts, tests/voice-decide.test.ts and tests/voice-decide-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): decideTrace is written, in the working tree, but nothing calls it. Keep what is there and finish it. One small edit at a time; do not stop before all six points are done.

1. voice-trace-intents.ts: rename the interface `TraceJob` to `JobNames`, since src/core/trace.ts has another TraceJob; fix the imports in decide.ts.
2. decide.ts: add `jobNames(job)`, from the TraceJob of src/core/trace.ts to JobNames: each phase with its name and its number of events that have a run, and the roles as tracksOf(eventsOf(job)) from ../trace/view. decideTrace takes the real TraceJob and calls jobNames once. toTraceAction maps five more intents: open_trace, open_analysis and open_tower to `{ kind: 'space', space }`, library and mic_off to the VoiceAction kinds that toAction uses for them; its return type becomes `VoiceAction | undefined`. all_roles gets its own op `all_roles`, not search_off.
3. actions.ts: `only_role` calls `useTrace.getState().toggleTrack(a.role, true)` and `all_roles` sets `hidden` to an empty Set; both return traceCaption().
4. voice.ts, in handle, replace `const onScreen = …` and the condition after it: `const trace = useTrace.getState(); const job = trace.space === 'tower' ? undefined : trace.job;` and, when `decideAt !== undefined && !picking && (job || onScreen)`, `verdict = job ? await decideTrace(text, job, decideAt) : await decide(text, onScreen, decideAt)` with the types satisfied without a non-null assertion. What follows stays as it is.
5. voice-intents.ts: the target question names the layer or node in the tower and the phase or role in a job: put the words beside `say` in SPACES. The trace `say` does not contain MISHEARD, which is about nodes. The tower's questions stay exactly as they are.
6. Tests: in tests/voice-trace-decide.test.ts jobNames on a small real job, the five new intents, and execute() with only_role and all_roles changing `hidden` in useTrace; in tests/voice-trace-intents.test.ts the target question for trace says phase or role, and the tower's is unchanged.

Files: src/core/voice-trace-intents.ts, src/core/voice-intents.ts, src/app/voice/decide.ts, src/app/voice/voice.ts, src/app/voice/actions.ts, src/app/voice/trace-commands.ts, tests/voice-trace-decide.test.ts+, tests/voice-trace-intents.test.ts, src/app/voice/commands.ts (optional), tests/voice-decide.test.ts (optional)
