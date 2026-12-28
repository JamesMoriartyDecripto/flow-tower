# 552-03: messages take two lines, and the list keeps its height on small screens

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/styles.css lines 87-95, 303-346, 492-507, 586-616, src/app/hud/phone.css lines 1-45, src/app/trace/feed.css, e2e/live.spec.ts, e2e/layout.spec.ts lines 1-65.
Reuse: `line-clamp` as in `.lib-main .lib-name` (src/app/styles.css:227); `var(--vh)` for heights, never `vh`. Search before writing a rule.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

A message is cut after one line, so the reason of a step is lost. At 683x384, a 1366x768 screen at 200% zoom, the list is 70px high and shows one row.

1. styles.css: in `.livefeed` the message of a row takes up to two lines and long words wrap; the replay feed (`.trace-feed`) keeps one line. The full text stays in the `title`.
2. styles.css: in a window up to 520px high, when no `.inspector`, `.nodelist` or `.issues` is open, the panel may grow to `calc(100 * var(--vh) - 160px)`, the room between the top bar and the bottom bar. In such a window up to 760px wide, where the tower's card (`.towerinfo`) is above the panel in the same column, the card is hidden while the panel is open, as phone.css:39 does on a phone. The rules for a selected node stay as they are.
3. A case in e2e/live.spec.ts at 683x384: with the panel open and six events posted for a node, the list `.livefeed .feed` is at least 120px high, the panel does not overlap `.topbar` or `.controls`, and a long message is taller than a short one.

Skills: tests, design
Files: src/app/styles.css, e2e/live.spec.ts
