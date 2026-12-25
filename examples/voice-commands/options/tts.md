# Spoken replies: text-to-speech (Gemini 3.8 Flash-Lite TTS chosen)

## How it works

When Settings > Spoken replies is on (the default), the agent's answer goes to `POST /api/voice/speak` (`src/server/voice.ts`).
The server sends it to OpenRouter's speech endpoint (`/audio/speech`) with the model, the voice, `provider: { zdr: true }` and the format the model supports (`wav` for Google voices, `mp3` for the others), cut at 800 characters. Google voices also get `instructions`: calm, confident and friendly.
The page plays the audio in an `<audio>` element (`speak()` in `src/app/voice/agent.ts`): browsers cancel the echo of media elements in the microphone, so the agent does not hear itself.
`FLOW_TOWER_TTS_MODEL` and `FLOW_TOWER_TTS_VOICE` pick another model and voice.

## The options

Prices are per million characters, from OpenRouter's list on 2026-10-10 (ElevenLabs corrected on 2026-12-25, from a billed request). The Google row is computed from billed requests, because it is priced per audio token.

| Model | Languages | Price | Zero data retention | Verdict |
|---|---|---|---|---|
| `google/gemini-3.8-flash-lite-tts` | Many, one voice for all of them | about $12/M | Yes (Google endpoint) | **Chosen** (since #518) |
| `google/gemini-3.8-flash-tts` | Many, one voice for all of them | about $18/M | Yes (Google endpoint) | Slower: 2.2 s for a short sentence |
| `elevenlabs/eleven-flash-v2.5` | 32, one voice for all of them | $40/M | Yes (ElevenLabs endpoint) | Previous default: fastest, dearest |
| `microsoft/mai-voice-2.1-flash` | 23 | $15/M | Yes (Azure endpoint) | Cheaper, but each voice is tied to a language |
| `deepgram/aura-2` | Several, with Italian voices | $30/M | Yes (Deepgram endpoint) | Dearer, voice per language |
| `deepgram/flux-tts` | English only | $45/M in the list | Yes (Deepgram endpoint) | English only; no traffic on its endpoint when checked |

## Why chosen / why not

The agent replies in the language the user spoke, which can change from one turn to the next.
The maintainer asked for a calm male voice at a lower price, and picked `Charon`. Gemini voices speak every language with the same voice and follow a delivery instruction.
Measured twice each on 2026-12-25 (illustrative):

| Voice | Short sentence (54 characters) | Two sentences (144 characters) | Cost of the short one |
|---|---|---|---|
| Gemini 3.8 Flash-Lite, Charon, calm | 1.5 s | 2.6-2.7 s | $0.0008 |
| Gemini 3.8 Flash, Algieba, calm | 2.2-2.4 s | 3.8-4.3 s | $0.0010 |
| ElevenLabs Flash v2.5, alice | 0.4 s | 0.5 s | $0.0022 |

The slower start is the price of the change. The cached acknowledgement (#70) covers it, and later sentences are synthesized while the first plays. For the fastest replies set `FLOW_TOWER_TTS_MODEL=elevenlabs/eleven-flash-v2.5` and `FLOW_TOWER_TTS_VOICE=george`. Other calm male Gemini voices: `Algieba`, `Enceladus`, `Umbriel`.
MAI-Voice-2.1-Flash is close in price, but its voices belong to a language, so the server would have to pick a voice per reply.
Aura-2 has Italian voices but costs more; Flux TTS is English only.

## Sources

Checked 2026-10-10; Google models, ElevenLabs price and formats checked 2026-12-25.

- https://openrouter.ai/api/v1/models?output_modalities=speech (models, languages, prices)
- https://openrouter.ai/api/v1/endpoints/zdr (zero-retention endpoints)
- https://openrouter.ai/api/v1/models/elevenlabs/eleven-flash-v2.5/endpoints and https://openrouter.ai/api/v1/models/deepgram/flux-tts/endpoints
- https://docs.atmoky.com/known-issues (echo cancellation and media elements; unverified)
- https://openrouter.ai/docs/guides/overview/multimodal/tts (formats, instructions)
