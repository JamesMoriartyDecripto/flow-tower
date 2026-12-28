# 553-09: a clip is sent as WAV

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/app/voice/transcribe.ts, src/app/voice/early.ts, src/app/voice/mic.ts lines 1-100, src/app/voice/voice.ts (the `early` and `clip` events), tests/voice-early.test.ts, tests/voice-interrupt-wire.test.ts, tests/voice-ahead.test.ts.
Reuse: `base64` (transcribe.ts). The browser decodes and resamples by itself: `new OfflineAudioContext(1, 1, 16000).decodeAudioData(buffer)` gives the samples at 16 kHz, also from the early copy of a WebM recording (measured: 11 ms). No WAV writer exists in the repo.
Verify: `run typecheck`, then `run test` on the unit test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Found in the real browser: Groq answers 400 "Audio file is too short" to every clip that Chrome records, because MediaRecorder writes WebM without its duration, and OpenRouter does not try another provider after a 400. As WAV the same clips are transcribed, in 0.47 s in the median.

1. New src/app/voice/wav.ts: `toWav(audio)` decodes a recorded blob and gives a WAV blob: 16 kHz, one channel, 16 bit, samples clamped to -1..1. `wavOf(samples, rate)` is the pure part (44 byte header and samples). `transcribe(audio, signal?)` converts, then uploads with `format: 'wav'`.
2. The recording format is no longer passed around: the `early` and `clip` events, `early.start` and `early.take` lose the format parameter, and mic.ts loses the code that worked it out (it keeps the list of MIME types to record with).

Tests: new tests/voice-wav.test.ts for `wavOf` (the header fields: RIFF size, WAVE, PCM, 1 channel, 16000 Hz, byte rate 32000, 16 bit, data size; 1, -1, 0 and 2 become 32767, -32768 or -32767, 0 and 32767). In the existing test files that upload a clip, mock `toWav` to give back the blob, and drop the format argument; nothing else in them changes. One of them checks that the upload has `format: 'wav'`.

Skills: tests
Files: src/app/voice/wav.ts+, src/app/voice/transcribe.ts, src/app/voice/early.ts, src/app/voice/mic.ts, src/app/voice/voice.ts, tests/voice-wav.test.ts+, tests/voice-early.test.ts (optional), tests/voice-interrupt-wire.test.ts (optional), tests/voice-ahead.test.ts (optional)
