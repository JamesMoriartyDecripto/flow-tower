# 525-12: true times, the final report, and clean lines on the terminal

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; append to test files, change no case but the ones named.
Read tools/squad/trace.mjs, tools/squad/decide.mjs, tools/squad/steps.sh (the two `trace.mjs" add` calls), tools/squad/run.mjs (every line with `trace`), tests/squad-trace-steps.test.ts, tests/squad-trace-run.test.ts, tests/squad-decide.test.ts.
Verify: `run typecheck`, then `run test` on those three test files and tests/squad-scripts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests, bash-3-2

Why (#525): the record is read as a timeline, so a wrong time is a wrong fact, and the model's own report is where it says why.

1. steps.sh gives the commit event the start time of the check, so a commit seems to last as long as the whole check. trace.mjs `add`: --started becomes optional and is now when left out (its usage line too). steps.sh leaves it out for the commit. Remove the comment above that call.
2. run.mjs, the loop's accepted finish: the report is never recorded, because finish is not a tool event. Write one event of kind 'report', name the role, output the report, started = ended = now, before record('finish', …). The one-request mode already has its answer as the output of its call: no change there.
3. decide.mjs prints the finding's file and severity as the model wrote them: an escape sequence there reaches the terminal. All three fields go through oneLine, and a missing one prints as '-'.
4. Comments added by this work in run.mjs, steps.sh, trace.mjs and decide.mjs: remove the ones that narrate our own code or carry a bare `(#525)`; keep the date +%N note without the number, and the doc comments on exports. Touch no older comment.
5. Append: in tests/squad-trace-steps.test.ts the commit event starts no earlier than the check event ends; in tests/squad-trace-run.test.ts a coder run has one 'report' event with the finish text, after its last call; in tests/squad-decide.test.ts a finding whose file holds \u001b[2J and that has no severity prints one line with '-' and no escape character.

6. Continuation: items 1 to 5 are in the working tree, uncommitted, and right. Keep them. One case is left: in tests/squad-trace-run.test.ts, 'a coder run that reads a file then finishes records input role, input task, call, tool, call in order' now also gets the report as its last event. That is the behaviour item 2 asks for: add it to the expected list and to the case's name. Also append one case to tests/squad-trace-steps.test.ts: `add` without --started writes an event that starts and ends within the test's own time.

Files: tools/squad/trace.mjs, tools/squad/decide.mjs, tools/squad/steps.sh, tools/squad/run.mjs, tests/squad-trace-steps.test.ts, tests/squad-trace-run.test.ts, tests/squad-decide.test.ts
