# 588-4 14: what the last review found

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an **exported** symbol; invented texts in the tests; change no existing expectation but the help texts named below.
Read src/core/hermes-log.ts (`readHermesSession`, `firstOfEachUid`), src/cli/codex-subagents.ts, bin/help-table.js (entry `record`), man/flow-tower.1, tests/hermes-log.test.ts, tests/cli-help.test.ts.
Reuse: nothing new.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. src/core/hermes-log.ts: the hidden rows and the compaction summaries are left out before `firstOfEachUid`, not in the loop after it: a hidden row must not take the place of a visible one with the same time or the same `message_uid`.
2. src/cli/codex-subagents.ts: `roleOf` parses only the first line of the text, which is the subagent's own `session_meta`, not the whole file again. Remove the comment above `dayFilesIn`, which is not exported.
3. bin/help-table.js, the parameter `<session.jsonl>` of `record`: `a Claude Code, Codex or Pi session log; the sessions of its subagents are read too`. The same line in man/flow-tower.1, as `roffManual()` gives it.
4. Append to tests/hermes-log.test.ts: a hidden user row and a visible one at the same time give one turn with the visible prompt; the same for a compaction summary.

Files: src/core/hermes-log.ts, src/cli/codex-subagents.ts, bin/help-table.js, man/flow-tower.1, tests/hermes-log.test.ts, tests/cli-help.test.ts (optional)
