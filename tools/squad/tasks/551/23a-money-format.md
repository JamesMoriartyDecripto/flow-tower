# 551-23a: one dollar never reads as a thousand

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/time.ts lines 107-120, src/app/trace/words.ts lines 48-53, src/server/alerts.ts lines 85-88.
Reuse: `usd` in src/app/trace/time.ts:118 is what all of Trace and Analysis calls; keep its name, its place and its "unknown". The rule for small amounts exists in src/server/alerts.ts:87 (a later step moves it to the new function). Nothing shared exists in src/core. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`usd` always prints three decimals: one dollar is "$1.000", which a reader used to a point between thousands takes for a thousand.

1. New src/core/numbers.ts with one exported function `dollars(n: number): string`: from 0.1 up, and for 0, two decimals with a comma between thousands ("$1.05", "$0.50", "$0.00", "$1,234.50"); above 0 and under 0.1, four decimals ("$0.0136"). Use `toLocaleString('en-US', …)` so the text is the same on every machine. An amount that rounds up to 0.1 ("0.09999") prints "$0.10", not "$0.1000". The doc comment says what it returns, with examples. New tests/numbers.test.ts with those cases and 0.1, 1, 999.999 ("$1,000.00").
2. time.ts, `usd`: "unknown" for undefined, otherwise `dollars(cost)`. Update the examples in the doc comment of `costText` in words.ts. In the tests below change only the expected dollar texts to the new format ("$0.500" is "$0.50", "$0.067" is "$0.0670", "$0.000" is "$0.00", "$1.234" is "$1.23").

Skills: tests
Files: + src/core/numbers.ts, + tests/numbers.test.ts, src/app/trace/time.ts, src/app/trace/words.ts, tests/trace-board-improve.test.ts, tests/trace-board-time.test.ts, tests/trace-board-top.test.ts, tests/trace-causes.test.ts, tests/trace-data.test.ts, tests/trace-feed.test.ts, tests/trace-normal.test.ts, tests/trace-trend.test.ts, tests/trace-words.test.ts, tests/voice-trace-report.test.ts
