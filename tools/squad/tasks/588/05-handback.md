# 588 05: a subagent that hands back its work has finished

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/core/claude-log.ts, src/core/claude-job.ts, tests/claude-log.test.ts, tests/claude-job.test.ts.
Reuse: `toTurn`, `promptOf` and `OpenTurn` in src/core/claude-log.ts; the line helpers of tests/claude-log.test.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): on a real session of 230 runs, 47 subagents that had finished were recorded without an end or as "stopped", and Trace shows both as failed. A subagent ends by calling the tool `SubagentHandback` with its report in `input.message`; its last request then has the stop reason `tool_use`, and no answer follows. Also, a message that arrives before the agent has answered the one before it left an empty turn, shown as "stopped".

1. src/core/claude-log.ts, `toTurn`: a turn is finished also when its last tool is `SubagentHandback`, done and not failed. `report` is then the `message` of its input when it is a text. The rule on the stop reason stays for every other turn.
2. src/core/claude-log.ts, `readClaudeLog`: a prompt line that comes while the current turn has no request yet does not open a turn. Its text is added to the `prompt` of the current one after an empty line, and the `origin` becomes `human` when either of the two is `human`; otherwise the first one stays.
3. Append to tests/claude-log.test.ts: a turn that ends with a handback is finished and has its report; a handback whose result is an error is not finished; a handback without a result is not finished; a turn that goes on after a handback with another tool is not finished; two prompts in a row, `peer` then `human`, with one answer give one turn with both texts and origin `human`; two prompts of `task-notification` then `peer` keep `task-notification`; a prompt after a request still opens a new turn.
4. Append to tests/claude-job.test.ts: a subagent with two turns, each closed by a handback, has two runs with outcome "finish", an end, and a report event.

Files: src/core/claude-log.ts, tests/claude-log.test.ts, tests/claude-job.test.ts
