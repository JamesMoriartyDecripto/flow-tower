# 552-02: machine and user are written once when every row has the same

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/hud/LiveFeed.tsx lines 28-145, src/app/live.ts lines 225-246, tests/live-feed.test.ts, src/app/styles.css lines 316-346.
Reuse: `foldRepeats` in src/app/live.ts:235 gives the rows of the panel; the `.chip` and `.feed-chips` classes of src/app/styles.css:318. Nothing computes a shared machine or user today. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

Each row of the Live panel ends with a line of two chips, machine and user. On one computer they are the same on every row and take a third of the height.

1. live.ts, next to `foldRepeats`: `sharedOrigin(rows: FlowEvent[]): { host?: string; user?: string }`, exported with a doc comment. Each of the two is there only when every row has that same value; with no rows it is empty. Cases in tests/live-feed.test.ts: all the same; two users on one machine (host only); one row without a host (user only); no rows.
2. LiveFeed.tsx: the shared ones are shown once, as the same chips with the same titles, at the right end of the line `.feed-legend`. A row shows its chip only for what is not shared, and no `.feed-chips` line when nothing is left. `FeedRow` is memoized: what it needs arrives as props that are compared, plain strings or booleans. Write the two chips once, as one small component used by the legend line and by the row. styles.css: only what places the chips at the right end of the line, which may wrap.

Skills: tests, design
Files: src/app/live.ts, src/app/hud/LiveFeed.tsx, src/app/styles.css, tests/live-feed.test.ts
