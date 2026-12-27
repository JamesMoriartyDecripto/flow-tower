# 529 03b: the tools that drive the job

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/voice/tools.ts lines 1-75 and the `navigate` case, src/app/voice/{trace-report,trace-tools}.ts, tests/voice-trace-tools.test.ts, src/app/trace/{store,keys,opened,texts,view}.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): the agent has no tool that reads or moves Trace and Analysis.


Each call to edit_file adds at most 100 lines.

1. Add the tools below to TRACE_TOOLS and runTraceTool. If trace-tools.ts would pass 300 lines, the new ones go in src/app/voice/trace-act-tools.ts, which trace-tools.ts imports.
2. Act tools: `trace_open_job { job }`, a number of trace_jobs or the job's own name or issue number, awaited, then says what is open; `trace_view { do, phase?, to_phase?, roles?, words? }` with do = whole_job | next_event | previous_event | next_phase | previous_phase | next_problem | replay | pause | show_phases | only_roles | all_roles | search | back. show_phases sets the range from phase to to_phase (showPhase, then showPhase with extend); only_roles hides the other tracks (names matched with score against tracksOf); the rest use runTraceAction or the store. replay and pause set `playing` to true and false. It answers with what is now in view: phase, event, range as dates, filters.
3. `trace_text { event?, which, tool? }` with which = prompt | report | output | tool_input | tool_output, tool = the tool's number in the event: reads the text from the opened file's own texts (openedOf) or with textOf, and returns it cut at 8,000 characters with `truncated`. The description says: only when the user asks to hear, read or explain that text. A text that is gone returns an error that says texts are kept 14 days.
4. trace_open_job works with no job open, like trace_jobs.
5. Add to tests/voice-trace-tools.test.ts: only_roles hides the others; show_phases sets the range; next_problem opens it; replay and pause; trace_open_job by number and by issue number; trace_text reads the opened file's own text and never calls fetch for it, is cut at 8,000 characters, and says when a text is gone.

Files: src/app/voice/trace-tools.ts, src/app/voice/trace-act-tools.ts+ (optional), tests/voice-trace-tools.test.ts
