# 533 03: two hidden costs of a redraw

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/time.ts lines 95-121, src/app/trace/useTraceFrame.ts, tests/trace-time.test.ts lines 1-30. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): at each redraw `clock` builds a date formatter for every tick, and an observer measures the page at every change of any node.

1. time.ts, `clock`: two Intl.DateTimeFormat kept at module level, with and without the day, and their format(). The text does not change.
2. useTraceFrame.ts: the MutationObserver measures only when an added or removed node is one of PANELS or holds one. Put the test in an exported pure function `touchesPanels(nodes, selector)` that takes anything with `matches` and `querySelector`.
3. Tests: clock gives the same text as toLocaleString with the same options, with and without the day, for three times; touchesPanels with a panel, with a node that holds one, with neither and with a text node.

Files: src/app/trace/time.ts, src/app/trace/useTraceFrame.ts, tests/trace-time.test.ts, tests/trace-frame.test.ts (optional), tests/trace-follow.test.ts (optional)
