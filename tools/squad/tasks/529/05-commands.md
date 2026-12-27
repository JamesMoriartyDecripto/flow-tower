# 529 05: short commands in Trace and Analysis

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/voice/commands.ts lines 1-65 and 185-275, src/app/voice/actions.ts, src/app/voice/voice.ts lines 78-135, src/app/voice/toolset.ts, src/app/trace/{keys,store}.ts, tests/voice-commands.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): "prossimo", "indietro" and "mostra tutto" move the hidden tower while a job is on screen.

1. New src/app/voice/trace-commands.ts, pure: `TraceOp` = next | previous | next_phase | previous_phase | next_problem | replay | pause | whole | back | search_off, `type TraceVoice = { kind: 'space'; space: Space } | { kind: 'trace'; op: TraceOp }`, `parseTrace(text, space): TraceVoice | undefined`. Whole phrases only, on norm()ed text, from one table of Italian and English phrases.
2. From any workspace: apri/vai a/mostra + trace (also `la timeline`, `la traccia`), open/go to/show + trace (also `the timeline`); the same verbs + analysis, `l analisi`, `the analysis`. In Trace or Analysis only: trace or analysis alone; torre, torna alla torre, vai alla torre, tower, back to the tower, go to the tower; il prossimo, prossimo, avanti, prossimo evento, next, next event; il precedente, precedente, evento precedente, previous; prossima fase, fase successiva, next phase; fase precedente, previous phase; prossimo problema, prossimo errore, next problem, next error; riproduci, fai partire il replay, play, replay; pausa, ferma, stop, fermati, pause; tutto il lavoro, mostra tutto, whole job, show everything; indietro, torna indietro, back, go back; togli i filtri, clear the filters.
3. commands.ts: VoiceAction gains TraceVoice's two kinds, both in FIXED_KINDS. VoiceContext gains optional `space` and `traces` (a job is recorded or open). parseCommand asks parseTrace first when `traces` is true. When `space` is trace or analysis and it finds nothing, only library, hub, mic-off and an explicit `apri/open progetto/project …` may still come from the tower's rules; everything else is `unknown`, so it goes on to the models.
4. actions.ts runs them: goTo for a space; runTraceAction, or `playing` set to true or false, for an op; search_off clears hidden, picked and query. The caption says what happened in a few words, with the phase or event now open. A tour is stopped by both kinds, as by any other action.
5. voice.ts parseNow passes space (workspace()) and traces.
6. Tests in tests/voice-trace-commands.test.ts: each phrase in a table; in the tower `il prossimo` and `indietro` are what they were; `apri trace` with no recorded job goes on as today; in Trace a node's name is `unknown`; execute moves the trace store and leaves the selected node as it was.

Files: src/app/voice/trace-commands.ts+, src/app/voice/commands.ts, src/app/voice/actions.ts, src/app/voice/voice.ts, tests/voice-trace-commands.test.ts+, tests/voice-commands.test.ts (optional)
