# 532 12: Now follows the selection, and the browser tests press the real buttons

Rules: English only; edit only the files named below; TypeScript strict; no comment; never change e2e/trace-data.ts. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/feedLinesOf.ts, src/app/trace/ReplayFeed.tsx, src/app/trace/BarControls.tsx lines 60-95, e2e/trace.spec.ts lines 1-112 and 300-340, e2e/trace-data.ts (the names and times of the events), tests/trace-feed.test.ts lines 1-15. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#532): while a selection replays, Now lists runs outside it. Four browser tests look for buttons that do not exist.

1. feedLinesOf.ts: export `feedEvents(state)`, the events linesOf already chooses; linesOf uses it. ReplayFeed.tsx gives `feedEvents(state)` to runningAt, in the useMemo beside the lines. The clock keeps using every event of the job.
2. tests/trace-feed.test.ts: with two runs that overlap and one of them pinned, feedEvents holds only that one; with nothing chosen it holds both. The test must fail without the change.
3. e2e/trace.spec.ts, the four feed tests: the button is `Replay` while still and `Pause` while playing; the speed is the select named `Speed`, values 0.25 to 4. startReplay clicks `Replay`, exact. A test that reads lines as they grow uses speed 0.25.
4. After a click on an error, or a stop at an error, the replay is still when no `Pause` button is there and a button whose name starts with `Replay` is.
5. At 800x600 the feed starts as an icon, on purpose: open it with its own button first (its name is in src/app/trace/Details.tsx), then check the width.

Files: src/app/trace/feedLinesOf.ts, src/app/trace/ReplayFeed.tsx, tests/trace-feed.test.ts, e2e/trace.spec.ts
