# 551-23c: large counts read the same on every machine

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/core/numbers.ts, tests/numbers.test.ts, and the lines named below.
Reuse: `count` in src/app/hud/DbView.tsx:7 is the function to share: move it. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`toLocaleString()` with no locale follows the computer: 1234 tokens is "1,234" on one and "1.234" on another.

1. Move `count` from DbView.tsx to src/core/numbers.ts, exported with a doc comment ("12,345"), and import it in DbView.tsx. Add its cases to tests/numbers.test.ts (999, 12345).
2. Call it where a number is printed with `toLocaleString`: src/app/ops.ts:25 and :45, src/app/hud/Library.tsx:333, src/app/hud/Inspector.tsx:159, src/app/trace/EventDetails.tsx:24 (undefined stays "unknown"), src/app/trace/RawText.tsx:41. Leave the dates alone. If a file already has a local called `count`, import it under another name.

Skills: tests
Files: src/core/numbers.ts, tests/numbers.test.ts, src/app/hud/DbView.tsx, src/app/ops.ts, src/app/hud/Library.tsx, src/app/hud/Inspector.tsx, src/app/trace/EventDetails.tsx, src/app/trace/RawText.tsx
