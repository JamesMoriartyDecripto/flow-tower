# 532 08: a feed that can be read

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/ReplayFeed.tsx, src/app/trace/feed.css, src/app/trace/feedNow.ts, src/app/trace/Details.tsx (its section and panel-scroll), src/app/trace/trace.css (the rules of trace-details and trace-feed), src/app/styles.css lines 275-310, src/app/trace/charts.css lines 10-32, src/app/trace/time.ts (clock, duration, usd), src/core/trace.ts lines 8-22, tests/trace-feed.test.ts lines 1-30. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): on a real job the rows are squeezed to a few pixels and cannot be read: the list is a flex column, and a row with overflow hidden shrinks. The headings are too large and the buttons look like text.

1. feed.css, every rule under `.trace-feed` so the live feed of the Tower tab does not change: the panel is a flex column; the heading, the Now part and the buttons keep their height; only the list scrolls (flex 1, min-height 0, overflow-y auto), and its rows and the Now rows never shrink (`flex: none`, line height at least 20px).
2. The headings use the sizes and margins of the details panel: `Replay · <clock>` like its title, `Now` like its section headings (IN SHORT, PHASES). `<n> errors so far` stands on the line of the title, in the error colour; `1 error so far` for one.
3. The four buttons have a border, 4px 8px of padding, and the amber border and text when pressed, like the jump buttons of Analysis. `Stop at errors` stands apart from the three filters. They may wrap.
4. In the rows and in the title the clock shows only the time: pass clock the job's start as its previous tick when it is the same day, so `27 Dec, 14:13` becomes `14:13`.
5. The Now row has two lines: agent and model on the first; what it does, calls and cost on the second. A step of kind call says `waiting for the model`, a tool its name and target. `1 call`, `2 calls` (countOf in words.ts). Without costs yet, no cost is shown, never `unknown so far`. For a rebuilt run: `its calls have no times`.
6. Put the texts of point 5 in feedNow.ts as `nowLines(working)`, which returns the two strings, with tests: a call, a tool with a target, no step yet (`starting`), a rebuilt run, one call.

Files: src/app/trace/ReplayFeed.tsx, src/app/trace/feed.css, src/app/trace/feedNow.ts, tests/trace-feed.test.ts, src/app/trace/trace.css (optional)
