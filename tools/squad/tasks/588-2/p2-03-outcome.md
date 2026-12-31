# 588 p2-03: a job says how it ended

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/app/trace/judge.ts, src/app/trace/board/headline.ts, src/cli/record.ts (`EventRow`, `commandOf`, `recordClaude`), src/core/claude-job.ts (`claudeJob`, the `title` event), bin/commands.js (how `--tower` of `record` goes back with its value), bin/help-table.js (entry `record`), tests/trace-judge.test.ts, tests/record-cli.test.ts.
Reuse: `judgeAfter` and the `anchors` of `judge`; the `title` event of `claudeJob` as the pattern for the new event.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Analysis knows a good end only as a merge, a gate, a check or a review. A tower that delivers a report or closes a case has none of them, and always reads "No end recorded".

1. An event of the kind `outcome` without a run says how the job ended: `name` is the sentence, `status` `ok` or `error`.
2. src/app/trace/judge.ts: the last `outcome` is one more anchor beside the merge and the passed gate; the latest of the three counts. Good: `yes`, the line is its title with one final full stop, `proof: 'outcome'`. Bad: `no`, the same line, no proof. After a good one, a later failed check or a review that asks for changes makes it `not yet`, as after a merge, with the subject `Recorded as done`. Jobs without an `outcome` answer exactly as today.
3. src/app/trace/board/headline.ts: `outcome` reads `Delivered`, tone good.
4. src/cli/record.ts: a row of the kind `outcome` needs a `name` and a `status`; without them the usual error with its path. `record claude-code` takes `--delivered <what>` or `--failed <why>` (both, or an empty one: the usage, exit 2), and `claudeJob` gets an optional `outcome: { ok: boolean; line: string }` and adds the event `<session>#outcome`, at the end of the last turn or subagent, with `data: { who: 'person' }`.
5. bin/commands.js, bin/help-table.js (usage and two params), man/flow-tower.1 (`npm run man`). Usage: `usage: flow-tower record claude-code <session.jsonl> --tower <tower> [--delivered <what> | --failed <why>] | record rows <file.json|->`
6. Append tests: judge (good, bad, a later failed check, an older merge, a line that already ends with a full stop), headline, the command (delivered, failed, both, a row without status).

Files: src/app/trace/judge.ts, src/app/trace/board/headline.ts, src/cli/record.ts, src/core/claude-job.ts, bin/commands.js, bin/help-table.js, man/flow-tower.1, tests/record-cli.test.ts, tests/claude-job.test.ts, tests/trace-judge.test.ts, tests/trace-board-improve.test.ts (optional), bin/options.js (optional)
