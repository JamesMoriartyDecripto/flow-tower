# 552-04: the two new browser tests reach what they look for, and the replay feed keeps its look

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (an existing case changes only where this task says so).
Read e2e/live.spec.ts, e2e/trace-helpers.ts lines 1-45, the signature of `mockTraces` in e2e/trace-data.ts, src/app/trace/feed.css, src/app/styles.css lines 311-329.
Reuse: `mockTraces` (called as in `openTrace`, e2e/trace-helpers.ts:38, with `tower: t.name`), `workspaces`. Search before writing a helper.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

Both new cases of e2e/live.spec.ts fail for a reason of their own. The first: the buttons Trace and Analysis are on the page only when jobs are recorded. The second: a locator given to `filter({ has })` is looked up inside the row, so one that starts at `.livefeed` finds nothing.

1. e2e/live.spec.ts, the two cases added for #552 only: the first calls `mockTraces` before it opens the project; the second builds the inner locators from `page`. Both wait until every posted event has its row before they measure (press Clear first, as the first case of the file does). They open the same tower, find the same node, open the panel and post in the same way: write that once, as a function at the top of the file, used by both.
2. feed.css: `.trace-feed .feed-row .who` sets a color that now beats `.feed-row.error .who` of styles.css, so the name on an error line is no longer red. Names are `var(--amber)`, as they were before this branch, and red on an error line. `.trace-feed .feed-now`: its `font` shorthand resets the line height of 20px given above it; keep 20px.

Skills: tests, design
Files: e2e/live.spec.ts, src/app/trace/feed.css
