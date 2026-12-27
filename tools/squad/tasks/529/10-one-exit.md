# 529 10: one exit for what the voice reads from a job

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change.
Read src/app/voice/toolset.ts, src/app/voice/trace-act-tools.ts lines 160-215, src/core/redact.ts (exports only), tests/voice-trace-agent.test.ts, tests/voice-trace-tools.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the two test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): the second review found that in Trace the tool `screen` answers with the tower behind the job, and that only trace_text removes keys from what it returns, not the titles, notes and objections of the other tools.

1. toolset.ts, runAny: `screen` returns screenNow(), so it describes the job when a job is on screen.
2. toolset.ts: the answer of every trace_ tool passes through redact() in runAny, and so does the job's description in screenNow(). traceText keeps its own call, which must run before the cut.
3. trace-act-tools.ts, show_phases: a to_phase before the phase is an error that names both.
4. Tests: `screen` in Trace names the job and not the tower's layers; a key-shaped text in the title of an event comes out of trace_find redacted, and one in the job's title out of `screen` (build the sample from two parts, as the test of trace_text does); phases 3 to 1 is an error and the view does not move.

Files: src/app/voice/toolset.ts, src/app/voice/trace-act-tools.ts, tests/voice-trace-agent.test.ts, tests/voice-trace-tools.test.ts
