# 553-08: an early copy is not asked of a stopped recorder

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/mic.ts lines 60-165.
Reuse: `discard` and `cut` in mic.ts already ask `rec.state` before they touch a recorder.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`requestData()` throws on an inactive recorder. A recorder that failed is inactive until `onerror` ends the session, and the tick in between would throw at every turn of the timer.

1. mic.ts: the early copy is asked only of a recorder that is recording. Otherwise nothing is sent and the phrase goes on as without an early copy.

Files: src/app/voice/mic.ts
