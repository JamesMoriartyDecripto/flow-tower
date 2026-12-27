# 529 03a: the tools that read the job

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/voice/tools.ts lines 1-75 and the `navigate` case, src/app/voice/trace-report.ts, src/app/trace/{store,keys,opened,texts,view}.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): the agent has no tool that reads or moves Trace and Analysis.


Write each new file in two or three parts: write_file with the first part, then edit_file to add the rest. One call never holds more than 120 lines.

1. New src/app/voice/trace-tools.ts. `TRACE_TOOLS: ToolDef[]` and `runTraceTool(name, args): Promise<string>` returning JSON text, errors included, like runTool. Export `tool` and `str` from tools.ts for it. trace-tools.ts may import tools.ts; tools.ts must not import trace-tools.ts.
2. Read tools: `trace_jobs` (the recorded jobs, numbered from 1, newest first, with runs and cost, then the opened files; refresh() when the list is empty); `trace_overview`; `trace_phase { phase }`, a number or a name (name match with score() from commands.ts, at least 0.5): it also calls showPhase; `trace_event { event? }`, number, default the open one: it also calls openEvent; `trace_find { words }`; `trace_figures { topic }`. Each says in its description when to use it, in one or two sentences.
3. With no job open every tool but trace_jobs returns an error that says so. `traceScreen()` returns { workspace, job, phase, event, in_view } for the screen line.
4. tests/voice-trace-tools.test.ts: with a job set in useTrace and fetch stubbed: trace_phase by name moves the store; trace_event with no number reports the open one; trace_figures answers for each topic; an unknown phase is an error that lists the phases; no job open is an error, except for trace_jobs.

Files: src/app/voice/trace-tools.ts+, src/app/voice/tools.ts, tests/voice-trace-tools.test.ts+
