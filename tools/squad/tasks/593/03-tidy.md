# 593 03: two small corrections from the review

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to the existing test file, change only what is named here.
Read tools/squad/decide.mjs (`droppedBefore`), tests/squad-decide.test.ts (`lineAfter`).
Reuse: nothing new is needed.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#593, review): a comment in the tests repeats what the helper does, and `droppedBefore` with a finding that is not in the list cuts the last event (`findIndex` gives -1) and can answer with an unrelated drop.

1. tests/squad-decide.test.ts: the comment above `lineAfter` goes; the helper becomes `indentedLineAfter`.
2. tools/squad/decide.mjs: `droppedBefore` gives undefined when `finding` is not in `events`; one test for it.

Files: tools/squad/decide.mjs, tests/squad-decide.test.ts
