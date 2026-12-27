# 534 11: answers a person reads at a glance

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisAnswers.tsx, src/app/trace/Analysis.tsx lines 80-205, src/app/trace/charts.css lines 30-150, src/app/trace/tones.ts, tests/trace-answers.test.ts.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): seen in the browser at 1600, 1366, 800 and 390 px: `Yes` is grey, good and bad points look the same, nothing says a point can be clicked, the gaps between points are uneven, the table of the nodes is cut inside a narrow card, and the folded sections look like plain text.

1. The answer: a mark before the word and a colour on both: ✓ with TONE.check for yes, … with TONE.medium for not yet, ✕ with TONE.fail for no, ? with var(--dim) for not recorded. The mark has aria-hidden.
2. Points: every point starts with a small mark in its colour, ✓ TONE.check for what went well, ✕ TONE.fail for what went wrong, → TONE.edit for what to improve and what is still open. A point with events ends with a dim `show` and a pointer cursor, underlined on hover and focus-visible. All points have the same 4px gap, with or without a button; the line `Look at …` sits right under its proposal.
3. The table of the nodes leaves the card and becomes its own card `How did each part of the tower do?` in a full-width row under the four cards. Numbers are right-aligned, with tabular-nums. A cell of Lost or Failed calls above 0 is in TONE.medium. A cell of value 0 is dim.
4. Order and width: `Did it work?` and `Is this normal?` stand one above the other in the first column, then `What went well, and what went wrong?`, then `What to improve in the tower?`. Under 1100 px of width two columns, under 700 px one.
5. Analysis.tsx: a component `Fold({ name, hint, foldRef, children })` for the details: the summary is a full-width bar at least 36px high with the name in the style of h1 and the dim hint at its right; it has a border at the bottom and a pointer cursor. Hints: Time `where the time went`, Reviews `objections and how they ended`, Work `files, tools and checks`, Cost `by phase, model and run`.
6. Tests with renderToStaticMarkup: the mark of each answer, a point with events is a button with `show`, the node table is outside the card of the proposals.

Files: src/app/trace/AnalysisAnswers.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-answers.test.ts, tests/trace-screen.test.ts (optional), tests/trace-charts.test.ts (optional)
