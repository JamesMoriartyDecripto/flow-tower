# 593 06: a quote that is not text does not stop the list

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; change in the tests only what is named here.
Read tools/squad/decide.mjs (`droppedBefore`), tools/squad/gate.mjs:69, tests/squad-decide.test.ts (`seed` and the tests of the hint).
Reuse: the way `checkFinding` reads the quote, `typeof finding.quote === 'string' ? … : ''` (tools/squad/gate.mjs:69). `seed` in the test file.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#593, review): the quote of a finding is written by a model and stored as it came. `droppedBefore` calls `.trim()` on it, for the finding and for each earlier one. With a quote such as `42`, `decide.mjs --issue <n>` ends with `finding.data?.quote?.trim is not a function` and lists nothing. The gate already reads the quote only when it is text.

1. tools/squad/decide.mjs: one small helper gives the trimmed quote of a finding event, or an empty string when it is missing or not text. `droppedBefore` uses it for both findings. Nothing else changes.
2. tests/squad-decide.test.ts: append one test to the `describe` of the hint. Two open findings and an earlier dropped one on the same file, where the quote of an open one and of the dropped one is the number 42 and the other open one has a text quote. The command exits 0, lists every finding, and prints no `same quote as` line. `quote` in the parameter type of `seed` becomes `unknown`.

Files: tools/squad/decide.mjs, tests/squad-decide.test.ts
