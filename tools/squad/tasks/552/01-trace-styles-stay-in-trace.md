# 552-01: the styles of Trace do not reach the Live panel

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/trace/feed.css, src/app/trace/bar.css lines 136-215, src/app/trace/ReplayFeed.tsx lines 60-100, src/app/styles.css lines 305-331, src/app/hud/LiveFeed.tsx lines 113-145, e2e/live.spec.ts lines 1-35, e2e/trace-helpers.ts lines 1-45.
Reuse: the classes of `.feed-row` in src/app/styles.css:311-329 serve both feeds and stay. `workspaces` of e2e/trace-helpers.ts:6; `openProject`, `tower`, `ws`, `emit` of e2e/fixtures.ts. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

The Live panel of the Tower workspace (`.livefeed`) and the replay feed (`.trace-feed`) share `.feed-row`. After Trace has been opened once, feed.css squeezes the rows of the Live panel from 54px to 9px (its `overflow: hidden` removes their minimum height), and `.who` of bar.css turns their names amber, uppercase and opaque.

1. feed.css: every rule applies only inside `.trace-feed`; merge the rules that then repeat a selector. The replay feed keeps its look, except the name in a row (`.who`), which now takes `var(--white)`, as the names of the Live panel are. bar.css: `.who` (lines 142, 146, 159) and `.layer` (line 209) apply only inside `.trace-time`; `.trace.compact .who` must still win over them, so check its specificity.
2. A new case in e2e/live.spec.ts, "the Live panel looks the same after Trace and Analysis were open": open a tower, open the panel with `f`, post two events for one of its nodes (one with a long message), keep the height of the first `.livefeed .feed-row` and the computed color, text-transform and background-color of its `.who`; go to Trace, then Analysis, then Tower; the panel is visible (press `f` if it is not) and the four values are the same.

Skills: tests, design
Files: src/app/trace/feed.css, src/app/trace/bar.css, e2e/live.spec.ts
