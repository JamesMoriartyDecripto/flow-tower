# 532 13: a label on what the mouse is over in the timeline

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment; never change e2e/trace-data.ts. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/LaneEvent.tsx, src/app/trace/Lanes.tsx (the end, where LaneEvent is drawn), src/app/trace/TimeBar.tsx lines 60-80, src/app/trace/TowerTip.tsx, src/app/hud/Tooltip.tsx, src/app/trace/time.ts, src/app/trace/words.ts, src/app/styles.css lines 374-382, e2e/trace.spec.ts lines 28-34. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and tests/tip-placement.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#532): with the mouse on a block of the timeline, a person should read at once which phase it belongs to. The app has one tooltip for every element with a `title` (Tooltip.tsx): use it, add no second one.

1. New file src/app/trace/labels.ts, pure. `eventLabel(event, phase)` gives the lines: the name of the phase, when there is one; the title; who did it (the run's agent, else `who`) with the duration, joined by ` · `; `Failed` when it failed. `phaseLabel(phase)`, for a phase of the job, gives its name; its first start and last end as clocks (the second without the day when it is the same) with the duration; then `phaseLine` of words.ts for its events.
2. LaneEvent gets a prop `phase?: string` and sets `title` to the lines joined by a line break; its aria-label stays as it is. Lanes.tsx passes the name of the event's phase. The phase buttons of TimeBar.tsx use phaseLabel.
3. TowerTip shows the lines of eventLabel, one span each, so the tower and the timeline say the same.
4. Tooltip.tsx: a text with a line break gets the class `lines`, only from an element inside `.trace-time`; styles.css gives `.hud-tip.lines` `white-space: pre-line`. When the element is wider than 300px and a mouse opened the tip, the tip stands under the pointer: the anchor's left and right are the pointer's x.
5. Tests: tests/trace-labels.test.ts for eventLabel (a run, a script with no run, a failed one, one with no phase) and phaseLabel. e2e/trace.spec.ts: hovering an event shows the `tooltip` role with the name of its phase.
6. e2e/trace.spec.ts, `the replay feed names the running agent`: at speed 0.25 the first agent at work is `architect`, not `developer`: expect that one.

Files: src/app/trace/labels.ts, src/app/trace/LaneEvent.tsx, src/app/trace/Lanes.tsx, src/app/trace/TimeBar.tsx, src/app/trace/TowerTip.tsx, src/app/hud/Tooltip.tsx, src/app/styles.css, tests/trace-labels.test.ts, e2e/trace.spec.ts
