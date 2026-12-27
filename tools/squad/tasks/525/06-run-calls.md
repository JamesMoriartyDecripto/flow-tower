# 525-06: the inputs, the model calls and the tool calls of a run

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
tools/squad/run.mjs is over 400 lines already and is meant to grow by this step: that is accepted, do not split it.
Read tools/squad/trace.mjs, tools/squad/run.mjs from `const messages = [` to the end, tests/squad-trace-run.test.ts.
Verify: `run typecheck`, then `run test` on tests/squad-trace-run.test.ts, tests/squad-oneshot.test.ts and tests/squad-step-limit.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the record of a run must hold what the model was given, every call it made with start and end, and how it ended. With tracing off, output, exit codes and files stay exactly as today.

1. trace.mjs: export a pure `callData(answer)` that takes the JSON of a chat completion and returns { cost, promptTokens, cachedTokens, outputTokens, finishReason } from usage.cost, usage.prompt_tokens, usage.prompt_tokens_details.cached_tokens, usage.completion_tokens and choices[0].finish_reason, with the missing ones left out.
2. run.mjs, after `trace.startRun`: one event of kind 'input' per part, with the text as `input` and started = ended = now: name 'role' (the system text the run sends, without the skills), 'skills' (only when `skills` is not empty), 'task'. The system text is `oneshotSystem(...)` when the mode is not loop, else the first message.
3. run.mjs, each request to the model is one event of kind 'call', name the model, started before the request and ended after its answer is read: in the loop (`ask`), in `oneshotCall`, and around `batchOne`. status 'ok' with `callData` as data and the assistant text as output when there is one; status 'error' with data { error } (the message, at most 300 characters) when the request threw or the answer was not ok. A request that timed out and was sent again gives two events.
4. run.mjs, each tool call of the loop except finish is one event of kind 'tool': name the tool, data { target: what }, input the JSON of its arguments, output the result, status 'error' when the result starts with ERROR or EXIT, else 'ok'. Every event carries runId.
5. Append to tests/squad-trace-run.test.ts: a coder run whose mock first asks read_file and then finishes has the events input role, input task, call, tool, call in this order; the tool's output holds the file's text and its data.target the path; each has ended >= started; a read_file of a missing path has status error; an HTTP error leaves one call with status error; a reviewer (oneshot) run has one call with its output.

Files: tools/squad/run.mjs, tools/squad/trace.mjs, tests/squad-trace-run.test.ts
