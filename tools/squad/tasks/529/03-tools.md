# 529 03: the tools of the job

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/voice/tools.ts lines 1-75 and the `navigate` case, src/app/voice/trace-report.ts, src/app/trace/{store,keys,opened,texts,view}.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): the agent has no tool that reads or moves Trace and Analysis.

1. New src/app/voice/trace-tools.ts. `TRACE_TOOLS: ToolDef[]` and `runTraceTool(name, args): Promise<string>` returning JSON text, errors included, like runTool. Export `tool` and `str` from tools.ts for it. trace-tools.ts may import tools.ts; tools.ts must not import trace-tools.ts.
2. Read tools: `trace_jobs` (the recorded jobs, numbered from 1, newest first, with runs and cost, then the opened files; refresh() when the list is empty); `trace_overview`; `trace_phase { phase }`, a number or a name (name match with score() from commands.ts, at least 0.5): it also calls showPhase; `trace_event { event? }`, number, default the open one: it also calls openEvent; `trace_find { words }`; `trace_figures { topic }`. Each says in its description when to use it, in one or two sentences.
3. Act tools: `trace_open_job { job }`, a number of trace_jobs or the job's own name or issue number, awaited, then says what is open; `trace_view { do, phase?, to_phase?, roles?, words? }` with do = whole_job | next_event | previous_event | next_phase | previous_phase | next_problem | replay | pause | show_phases | only_roles | all_roles | search | back. show_phases sets the range from phase to to_phase (showPhase, then showPhase with extend); only_roles hides the other tracks (names matched with score against tracksOf); the rest use runTraceAction or the store. replay and pause set `playing` to true and false. It answers with what is now in view: phase, event, range as dates, filters.
4. `trace_text { event?, which, tool? }` with which = prompt | report | output | tool_input | tool_output, tool = the tool's number in the event: reads the text from the opened file's own texts (openedOf) or with textOf, and returns it cut at 8,000 characters with `truncated`. The description says: only when the user asks to hear, read or explain that text. A text that is gone returns an error that says texts are kept 14 days.
5. With no job open every tool but trace_jobs and trace_open_job returns an error that says so. `traceScreen()` returns { workspace, job, phase, event, in_view } for the screen line.
6. tests/voice-trace-tools.test.ts: with a job set in useTrace and fetch stubbed: trace_phase by name moves the store; only_roles hides the others; show_phases sets the range; next_problem opens it; trace_text reads the opened file's own text and never calls fetch for it, and says when a text is gone; an unknown phase is an error that lists the phases; no job open is an error.

Files: src/app/voice/trace-tools.ts+, src/app/voice/tools.ts, tests/voice-trace-tools.test.ts+
