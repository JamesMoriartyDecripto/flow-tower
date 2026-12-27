# 532 10: the error count and the file names in sight

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/feed.css, src/app/trace/ReplayFeed.tsx, src/app/trace/feedModel.ts lines 1-50, src/app/trace/feedNow.ts, tests/trace-feed.test.ts (the tests that name a target), src/app/trace/trace.css lines 36-48. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): the button that shrinks the panel covers `errors so far`, and a long path shows only its first folders.

1. feed.css: the line of the title leaves 36px free at its right, for the button.
2. feedModel.ts: `FeedLine` gets `full: string`, the text as it is now; `what` shows a target that is a path (it has a `/` and no space) by its last two parts, `trace/Lanes.tsx`. Lines still fold by `full`, not by `what`. Put the shortening in an exported function `shortTarget(target)`; nowLines in feedNow.ts uses it too.
3. ReplayFeed.tsx: the `title` of a row uses `full`.
4. Tests: shortTarget for a long path, a path of one part, a command with a slash and spaces; two files with the same last two parts and different folders do not fold.

Files: src/app/trace/feed.css, src/app/trace/feedModel.ts, src/app/trace/feedNow.ts, src/app/trace/ReplayFeed.tsx, tests/trace-feed.test.ts
