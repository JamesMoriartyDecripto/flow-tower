# 593 04: the hint says what it compares

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; change in the tests only what is named here.
Read tools/squad/decide.mjs (`droppedBefore`, the list), tests/squad-decide.test.ts (`seed`, `addFindings`, `Seed`).
Reuse: `seed`, `oneLine`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#593, security review): the hint says `same line as <id>`, but it compares the file and the quoted text, not the line number. That is right, since the code moves between two rounds (of 176 recorded pairs, 97 are on the same line number and 70 within 20 lines), but the words claim more than the check.

1. tools/squad/decide.mjs: `droppedBefore` also gives `name` (the file and line of the earlier objection), and the hint reads `  same quote as <id> at <name>, dropped: <reason>`, each part through `oneLine`.
2. tests/squad-decide.test.ts: one helper writes findings. `seed` takes what `addFindings` takes (id, name, quote, severity, what, each with the default of today), its callers go on working, and `addFindings` and the type `Seed` go.
3. The tests of the hint expect the new text, with one where the two objections are on different line numbers.

Files: tools/squad/decide.mjs, tests/squad-decide.test.ts
