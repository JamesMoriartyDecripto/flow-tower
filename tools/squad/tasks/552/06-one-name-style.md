# 552-06: the look of a name in Trace is written once, and the test fills the list

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (an existing case changes only where this task says so).
Read src/app/trace/bar.css lines 136-165, src/app/trace/feed.css, `.trace.compact .who` in src/app/trace/bar.css, src/app/trace/TraceSpace.tsx, src/app/styles.css lines 311-329, e2e/live.spec.ts lines 1-80, src/app/hud/LiveFeed.tsx lines 119-150.
Reuse: `.trace` is the root of the time bar and of the replay feed, and the Live panel is outside it. Search before writing a rule.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

`.trace-time .who` (bar.css) and `.trace-feed .feed-row .who` (feed.css) repeat the same padding, font, letter spacing, uppercase, amber and background.

1. That look is one rule, `.trace .who`, in bar.css; `.trace-time .who` keeps only what places a name in its lane (flex, sticky, left, z-index). feed.css has no rule for `.who`: on an error line `.feed-row.error .who` of styles.css gives the red, being more specific. Nothing changes on screen. In LiveFeed.tsx remove the comment above `<OriginChips>` in `FeedRow`: it describes what the component no longer always does.
2. e2e/live.spec.ts, the case about Trace and Analysis: it posts 14 events instead of two, one of them long. Rows are squeezed only when the list is full, and that is the defect the case is there to catch.

Skills: tests, design
Files: src/app/trace/bar.css, src/app/trace/feed.css, src/app/hud/LiveFeed.tsx, e2e/live.spec.ts
