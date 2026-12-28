# 551 03: what happened and what held it up: the chart

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/board/Chart.tsx, src/app/trace/board/board.css, src/app/trace/board/timeModel.ts, src/app/trace/chartRows.ts lines 1-50, src/app/trace/barModel.ts lines 1-60, src/app/trace/Ruler.tsx, src/app/trace/time.ts lines 85-150, src/app/trace/labels.ts, src/app/trace/costRows.ts lines 45-65, src/app/trace/chartParts.tsx, tests/trace-board.test.ts lines 1-30. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the first chart of the board, full width.

1. New src/app/trace/board/TimeChart.tsx, `TimeChart({ phases, hues, onPick })`: phases TracePhase[], hues the Map of agentHues, onPick takes TraceEvent[]. A wide Card, titled `What happened, and what held it up?`, its note timeNote(events). Null when there is no run.
2. The horizontal scale is `axis(events)` of time.ts, so a pause over 10 minutes is short here as in the time bar. Left margin: 96px, or 0 under a width of 560, where the name of the agent stands above its lane instead. Right margin 12px.
3. From the top: a row of phases, each a 4px line in var(--dim) from its first start to its last end with its name above, fitText to the room up to the next phase; each a Mark whose tip is phaseLabel joined by ` · ` and whose pick is its events. Then the lanes of agentLanes, each row 32px high in a lane of one row and 15px in others, 14px between lanes. Then the money, 90px high. Then the time: `ticks` of barModel.ts over [0, 1] with `clock`, as Ruler does.
4. The pauses of 1 s or more: a band over all the lanes filled with a hatch, an SVG `pattern` whose id comes from useId, with its length in the middle when the band is 60px or wider (`5.8 min`, and `waiting` under it), and a Mark with the tip `Nothing running for <duration>`.
5. A run is a rect at least 3px wide, rx 3, in its agent's hue. A failed run has fill-opacity 0.25, a 2.5px stroke var(--error), and `did not finish` when it fits. Another run shows its title when at least 6 characters fit, dark (#07162e) on the hue. Tip: eventLabel joined by ` · `, with the cost at the end when known. Pick: the run.
6. A check that ran outside a run is a rect in `color-mix(in srgb, var(--dim) 45%, transparent)`, or var(--error) at 0.6 when it failed, on the lane of the last run that ended before it, tip `Automatic check: passed · 58 s` or `failed`. With no such run it is left out.
7. The money, from spendSteps over [0, 1]: a stepped area in var(--dim) at 0.3 with a 2px line var(--white) on top, from 0 to niceMax of the total, two grid lines with their amounts at the left (inside the plot when the margin is 0), and `Money spent so far` above. Left out when no cost is known.
8. A Legend: each agent of the lanes with its hue, `automatic checks` when there is one, `nothing running` when there is a pause, `did not finish` when a run failed.
9. Tests in tests/trace-board-time.test.ts, with renderToStaticMarkup: the title and the note; one button for each run, with its cost in the name; a failed run says it did not finish; no money when no cost is known; nothing at all with no run.

Files: src/app/trace/board/TimeChart.tsx+, src/app/trace/board/board.css (optional), tests/trace-board-time.test.ts
