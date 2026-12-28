# 551-23b: the rest of the app writes money the same way

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/core/numbers.ts, src/app/live.ts lines 305-312, src/server/alerts.ts lines 1-20 and 80-90 and 125-135, src/app/hud/VoiceLearning.tsx lines 1-12 and 38-50, tests/hub-alerts-rules.test.ts lines 50-66.
Reuse: `dollars` from src/core/numbers.ts. Files under src/server import with the `.ts` extension (src/server/alerts.ts:7). Search before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Three places have their own rule for the decimals of a cost.

1. live.ts `formatUsage` and alerts.ts: call `dollars`; remove the local `usd` of alerts.ts and the comment above it. The texts the existing tests expect stay as they are. New tests/live-usage.test.ts for `formatUsage`: no cost, a cost of 0.0042, of 0.05 and of 1.05.
2. VoiceLearning.tsx: the three costs (total, a turn, reviews) through `dollars`.

Skills: tests
Files: src/app/live.ts, src/server/alerts.ts, src/app/hud/VoiceLearning.tsx, + tests/live-usage.test.ts, tests/hub-alerts-rules.test.ts (optional)
