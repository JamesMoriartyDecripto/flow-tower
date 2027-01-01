# 593 02: the list of open objections says which line was already dropped

Rules: English only; edit only the files named below; plain functions over classes; no comment but the kinds the style rules keep; append to the existing test file, never rewrite it; invented names in the tests.
Read examples/dev-squad/dev-squad.tower.yaml (node `decide`, `seen_before`), tools/squad/decide.mjs, tools/squad/runner-judge.mjs (`fileOf`), tests/squad-decide.test.ts.
Reuse: `openObjections`, `oneLine`. The expression that takes the line number off a file is in runner-judge.mjs (`fileOf`): export it from there, do not write it twice.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#593): of 172 recorded objections on a line already dropped in the same issue, 161 were dropped again after a new check, and 11 were real. The reviewers are not told, because a trial showed that they then miss real defects. The person who checks can be told, after the answer.

1. tools/squad/decide.mjs: a new exported pure function `droppedBefore(finding, events)`: the last finding written before `finding` with the same file (without its line number) and the same quote (trimmed), from another run (the id without its final `.<number>`), whose last decision is `dropped`; it gives `{ id, reason }`, or undefined. A finding without a quote has none. An objection dropped and later fixed or postponed does not count.
2. The list of `decide.mjs --issue <n>`: under an open objection that has one, a second line, indented by two spaces: `  same line as <id>, dropped: <reason>`, through `oneLine`. The other lines and the last line with the counts stay as they are.
3. Tests: the second line with id and reason; no line for another file, another quote, no quote, or the same run; dropped then fixed gives none; two earlier drops give the last; a reason with a newline stays on one line; the objection is still counted as open.

Files: tools/squad/decide.mjs, tools/squad/runner-judge.mjs, tests/squad-decide.test.ts
