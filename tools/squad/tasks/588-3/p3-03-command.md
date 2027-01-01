# 588 p3-03: the command flow-tower analysis

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/cli/record.ts (`towerOf`, `towerFileIn`, `towerIn`, `messageOf`, `fail`), src/cli/validate.ts, src/app/trace/towerFigures.ts, src/app/trace/scope.ts (`belongs`), src/server/trace-db.ts (`openTraces`), src/core/trace-job.ts (`buildJob`), src/core/trace-stage.ts (`stagesOf`), tools/squad/trace.mjs (`tracePath`), bin/commands.js, bin/options.js (`--since`, if history has one), bin/help-table.js (entry `record`), tests/record-cli.test.ts, tests/cli-help.test.ts, tests/fixtures/clean-env.
Reuse: `openTraces` (read-only), `buildJob` with `stagesOf`, `belongs`, `towerFigures`, `beforeAfter`, `usd` and `duration` (src/app/trace/time.ts), `percent` (normal.ts). The functions that turn a tower argument into a tower move from record.ts to a new file src/cli/tower-arg.ts, with the same messages, and both commands import them.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): a person at a terminal, or an agent with the optimize skill, reads the figures without the browser.

Usage line: `usage: flow-tower analysis <tower> [--since <date>] [--last <n>] [--json]`

1. New file src/cli/analysis.ts.
   - `<tower>`: a path or a name, as `record` takes it. No tower, a `--last` that is not a whole number from 1 to 500, or a `--since` that `Date.parse` does not read: a message or the usage, exit 2.
   - The jobs of the store that name this tower (`belongs`) and have at least one run, the last 20 by end or `--last`. Jobs of different sources are never mixed: one block for each source, most jobs first.
   - No store, or no job: `no recorded job names the tower "<name>": see flow-tower record`, exit 1.
   - `--json`: `{ tower, sources: [{ source, figures, comparison? }] }`, `comparison` only with `--since`.
   - Text, for each source: a line with the jobs and their dates; the endings; the usual values; one line for each node (node or agent, runs in jobs, finished, cost with `+` when some are unknown and `not recorded` when all are, median time, failed calls, objections kept and dropped); the advice with `in <n> of <m> jobs`. With `--since` the comparison: rows with before, after and the word, or `too few jobs to compare`; nodes that changed; advice gone, new, still.
   - The last line of the text, when there are fewer than 3 jobs: `Few jobs: these are examples, not a trend.`
   - It writes nothing, and prints no prompt, answer, title or tool result. It works with recording off, on what is already there.
2. bin/commands.js, bin/options.js, bin/help-table.js: the entry `analysis`, group `Agents`, after `record`, summary `what went well and badly in the recorded jobs of a tower`; the options go back with their exact values, as those of `record`. man/flow-tower.1 by `npm run man`, or by hand to the same text.
3. New file tests/analysis-cli.test.ts, with `spawnSync`, explicit `{ timeout: 30_000 }`, `cleanEnv`, a temporary `FLOW_TOWER_HOME` removed at the end, rows written with `openStore(...).replaceJobs`: text and JSON; two sources apart; `--since`; `--last 1`; no store; a tower without jobs; a bad date; a name in another case; a prompt and a title in the store are not in the output; the store file is the same before and after.

Files: src/cli/analysis.ts+, src/cli/tower-arg.ts+, src/cli/record.ts, bin/commands.js, bin/options.js, bin/help-table.js, man/flow-tower.1, tests/analysis-cli.test.ts+, tests/cli-help.test.ts (optional), tests/cli-options.test.ts (optional)
