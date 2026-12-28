# 553-01: transcription asks the fastest provider first, and a call the page left is cancelled

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/server/voice.ts lines 14-30, 58-160 and 206-240, tests/voice-server.test.ts.
Reuse: `upstream` (src/server/voice.ts:92) builds every call; `VOICE_DEFAULTS` (:14) holds the choices. Search before writing a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Measured on 20 synthetic phrases, zero data retention on: Groq first 0.42 s in the median (slowest 1.3 s), OpenRouter's own choice 0.95 s (slowest 4.1 s). `provider.sort` (latency, throughput) did not help. `order` is a preference: OpenRouter skips a provider that does not serve the model and falls back to the others.
The page will soon start model calls that it may cancel. Today the server keeps reading a cancelled stream to its end, holding one of the 6 slots of MAX_IN_FLIGHT.

1. The transcription request sends `provider: { zdr: true, order: ['groq'] }`, or `{ order: ['groq'] }` when `cfg.zdr` is off. The other routes keep their provider as it is. The provider name is one more entry of VOICE_DEFAULTS.
2. When the page closes the connection before the answer is complete, the upstream call of /, /chat, /decide and /speak is aborted and its slot is free again. The 30 s timeout stays. An abort for this reason writes no answer and logs nothing.

Tests, in tests/voice-server.test.ts: the existing case "forwards the audio to OpenRouter…" now expects the order too; without zdr the provider is only the order, and the chat route has no order; a client that aborts a /chat stream half way makes the signal given to the fake fetch abort, and 6 such aborted calls leave room for a seventh.

Skills: tests
Files: src/server/voice.ts, tests/voice-server.test.ts
