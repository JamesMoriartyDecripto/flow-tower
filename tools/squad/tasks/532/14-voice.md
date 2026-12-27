# 532 14: the voice assistant can read and explain every detail of the selected event

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/voice/trace-report.ts lines 1-190, src/app/voice/trace-tools.ts, src/app/voice/trace-act-tools.ts (viewOf and all of trace_text), src/app/voice/trace-prompt.ts, src/core/trace.ts lines 1-86, src/app/trace/store.ts (the state's `event`, `call`, `openEvent`), tests/voice-trace-report.test.ts lines 1-80, tests/voice-trace-tools.test.ts lines 1-60 and 225-290. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): with an event selected, the assistant can say only part of it: no clock times, tokens, commit, reason of an objection, nor which call is open, and it sees 12 tool calls at most.

1. Move eventReport to a new file src/app/voice/trace-event-report.ts, with what only it uses; helpers both files need are exported from trace-report.ts.
2. eventReport also gives: `started` and `ended` as clocks; `step`, `commit`, `url`; `failed`; tokens in, cached and out; the number of model calls; `rebuilt`, said as "the times of its single calls are not recorded"; for each objection its `why`, `fix`, `reason` and `commit`. A field with no value is left out, never invented. title, note and the texts of an objection are cut at 600 characters, not 160.
3. Each tool call has its `number` (its place among the event's tool calls, the one trace_text takes), its time, and whether a request and an answer can be read. At most 40, then `more`. A failed one is always listed, even past the 40.
4. JobView gets `call?: number` from the store. When a call of that event is open, eventReport adds `open_call` with that call's details. The store's `call` is an index in the run's steps: turn it into the tool's number, or say it is a model call.
5. trace_event with no number, or with the number of the event already open, does not call openEvent: that would close the open call and drop the selection. trace_text with no `tool` and which tool_input or tool_output uses the open call when it is a tool call.
6. TRACE_PROMPT: "this" means the open call first, then the open event, the phase, the job. When the user asks to explain or read an event in full: call trace_event, then trace_text for its prompt and for its report or output when they exist, then say what it was asked, what it did in order, what went wrong and how it ended, with its time and cost. The rule about raw texts stays: explain them, and read them word for word only when asked.
7. Tests: the new fields and the left-out ones; a failed call past the 40th is listed; the open call; trace_event on the open event keeps `call`; trace_text on the open call.

Files: src/app/voice/trace-event-report.ts, src/app/voice/trace-report.ts, src/app/voice/trace-tools.ts, src/app/voice/trace-act-tools.ts, src/app/voice/trace-prompt.ts, tests/voice-trace-report.test.ts, tests/voice-trace-tools.test.ts
