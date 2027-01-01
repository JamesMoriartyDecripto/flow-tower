# 593 01: a review started by the lead knows what was already dropped

Rules: English only; edit only the files named below; plain functions over classes; no comment but the kinds the style rules keep; append to the existing test files, never rewrite them; invented names in the tests.
Read examples/dev-squad/dev-squad.tower.yaml (node `pack`, `decided`), tools/squad/pack.mjs (`brief`, `head`), tools/squad/decide.mjs, tools/squad/runner-judge.mjs (`droppedList`), tools/squad/runner-quality.mjs (`REPEAT_RULE`, its use in `qualityRounds`), tools/squad/trace.mjs (`tracingOn`, `tracePath`, `SOURCE`), tools/squad/ledger.mjs (`projectOf`), tests/squad-pack.test.ts, the test file of decide.mjs.
Reuse: `droppedList`, `REPEAT_RULE`, `openStore`, `tracingOn`, `tracePath`, `projectOf`. Write no second list or rule.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#593): of 2136 recorded objections, 172 quote the same line as one already dropped in the same issue; 161 of them were dropped again, and 11 were real. The unattended runner already tells the passes what it dropped (#559); a review started by a lead does not.

1. `REPEAT_RULE` moves, unchanged and exported, from runner-quality.mjs to runner-judge.mjs, beside `droppedList`; runner-quality.mjs imports it.
2. tools/squad/decide.mjs: a new exported pure function `droppedObjections(events)`: the findings whose last `decision` event is `dropped`, as `{ file, what, reason }` in the order they were written. Only severity `medium` and `low`: critical, high and an unknown severity are left out. Two with the same file (without its line number) and the same quote are one, the last; a finding without a quote is never joined with another. An objection decided twice follows the last decision.
3. tools/squad/pack.mjs: the flag `--decided`, for `reviewer` and `security` only (with `lead-judge`: the usage, exit 1). After the brief, and before the answer format, the task has the section `## Already decided` with `droppedList(...)` and `REPEAT_RULE`. Without the flag the output is the same byte for byte.
4. The list comes from the trace store, read for the issue and the project of `--repo`. Tracing off, no store file, a store that does not open, or nothing dropped: no section, exit 0, and one line on stderr: `pack: no list of dropped objections (<reason>)`. The store is not created when its file is missing.
5. The usage line and the head comment of pack.mjs name `--decided`.
6. Tests, with a temporary `FLOW_TOWER_HOME`: the section with file, what and reason; a high one dropped is not listed; one fixed is not listed; dropped then fixed is not listed; two rounds with the same quote give one line; another issue and another project are not listed; tracing off; no store, and none created; a reason that holds a code fence or a newline stays on one line; no flag, no section; lead-judge refused.

Files: tools/squad/pack.mjs, tools/squad/decide.mjs, tools/squad/runner-judge.mjs, tools/squad/runner-quality.mjs, tests/squad-pack-decided.test.ts+, tests/squad-pack.test.ts (optional)
