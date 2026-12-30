# 559 part 7, 04: once for a person, always for a person

Rules: English only; edit only the files named below; plain JavaScript in tools/squad, TypeScript strict in tests; no new comment.
Read tools/squad/runner-quality.mjs lines 58-90 and 115-150, tools/squad/gate.mjs lines 92-112, tests/squad-runner-person.test.ts, tests/squad-gate.test.ts from line 285.
Verify: `run typecheck`, `run test tests/squad-runner-person.test.ts`, `run test tests/squad-gate.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. runner-quality.mjs: a kept finding with the same file and what as an entry of `state.open` with `person: true` is for a person again, whatever its other words or its severity say now. Test: a sensitive word only in `why` in the first round and not in the second, together with another finding that is fixed: no fix task of any round names the file of the first, and the pull request lists it once.
2. gate.mjs, `untickedForPerson`: the section under a heading ends at a line equal to `Plan:` (the section the runner writes next) or at the end of the text, no longer at the first line that is not a list item. So a note written by hand under the heading or between the boxes does not hide them. Tests: a note right after the heading, a note between two boxes, and a `- [ ]` line after `Plan:` that does not count. With two headings no line is counted twice.
3. tests/squad-gate.test.ts is over 400 lines: move its cases about boxes for a person, as they are, to a new file tests/squad-gate-person.test.ts, with the new ones of point 2.

Files: tools/squad/runner-quality.mjs, tools/squad/gate.mjs, tests/squad-runner-person.test.ts, tests/squad-gate.test.ts, tests/squad-gate-person.test.ts+
