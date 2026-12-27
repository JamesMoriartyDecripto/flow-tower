# 532 04: the feed on screen

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/ReplayFeed.tsx, src/app/trace/feedModel.ts, src/app/trace/feedNow.ts, src/app/trace/selectors.ts, src/app/trace/store.ts (clipIds, clipSpans, settled, head, from), src/app/trace/replay.ts (lineAt), src/app/trace/time.ts, src/app/styles.css lines 281-306. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): the frame is empty: it must say who is working now, the calls, and the errors, as the replay goes.

1. New src/app/trace/feedMoment.ts: hook `useMoment()`, the time the replay is at: axis time of lineAt(head, clipSpans, from), and the end of the job when head is undefined (at rest) and no start is chosen. It updates at most 8 times a second while playing, and at once when playing goes false or the head is moved by hand. It subscribes with useTrace.subscribe and keeps React state; no component subscribes to head.
2. ReplayFeed.tsx: lines = feedLines over focusedEvents(shownEvents(job, settled, hidden), picked, query), kept to clipIds when it is not empty, in a useMemo. Header: `Replay · <clock>` and `<n> errors so far`, when there are some.
3. `Now`: one row for each running run with agent, model, the present call, `<n> calls`, cost so far; `Nobody is working at this moment.` when there is none.
4. Buttons `All`, `Calls`, `Errors` with aria-pressed, then the lines of feedAt: clock, who, what, `×<count>` over 1. Use the classes feed, feed-row, run, done, error and feed-repeat of the live feed. A line is a button; its click comes in the next step.
5. New src/app/trace/feed.css for what those classes do not give. No line is wider than the panel: long texts are cut with an ellipsis, with the whole in `title`.
6. Test in tests/trace-feed.test.ts of the pure part of the moment, `momentOf(state)`: at rest, with a chosen start, during a replay.

Files: src/app/trace/ReplayFeed.tsx, src/app/trace/feedMoment.ts+, src/app/trace/feed.css+, tests/trace-feed.test.ts
