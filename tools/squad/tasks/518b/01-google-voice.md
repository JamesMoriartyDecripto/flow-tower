# 518b-01: spoken replies use a calm Google voice, in the format it supports

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/server/voice.ts (VOICE_DEFAULTS, the '/speak' route), tests/voice-chat-effort.test.ts (fake upstream), tests/voice-server.test.ts (the speech assertions).
Verify: `run typecheck` and `run test` on tests/voice-speech-format.test.ts and tests/voice-server.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the maintainer wants a calm male Google voice. Google speech models refuse `response_format: 'mp3'` (400: "Supported: pcm, wav") and take a separate `instructions` field for the delivery.

1. src/server/voice.ts: VOICE_DEFAULTS.tts becomes 'google/gemini-3.8-flash-lite-tts' and VOICE_DEFAULTS.voice 'Algieba'. When cfg.ttsModel is set to another model and cfg.voice is not set, the default voice would not exist there: use 'alice' for a model that starts with 'elevenlabs/', else VOICE_DEFAULTS.voice.
2. '/speak': for a model that starts with 'google/' send response_format 'wav' and instructions SPEECH_STYLE ('Calm, soft and warm, at a natural conversational pace, like a quiet guide speaking to one person.'), and answer Content-Type 'audio/wav'. For any other model: response_format 'mp3', no instructions, 'audio/mpeg', as now. Update the /speak line of the doc comment above voiceHandler (audio, not audio/mpeg).

New test file tests/voice-speech-format.test.ts (fake fetch, real http server on port 0):
- default config: upstream body has model 'google/gemini-3.8-flash-lite-tts', voice 'Algieba', response_format 'wav', a non-empty instructions, provider { zdr: true }; the answer's content type is audio/wav;
- ttsModel 'elevenlabs/eleven-flash-v2.5' with no voice: voice 'alice', response_format 'mp3', no `instructions` key, audio/mpeg;
- the same with voice 'george': voice 'george'.

Skills: tests

Files: src/server/voice.ts, tests/voice-speech-format.test.ts+
