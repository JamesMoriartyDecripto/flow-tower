# 518c-01: the spoken voice is Charon, and a quote in the transcript stays inside its quotes

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file.
Read src/server/voice.ts (VOICE_DEFAULTS, SPEECH_STYLE), src/core/voice-intents.ts (decisionQuestions), tests/voice-speech-format.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-speech-format.test.ts, tests/voice-decide-route.test.ts and tests/voice-intents-quote.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the maintainer picked another voice, and the security pass noted that a double quote in the transcript closes the quoted state of the decision prompt.

1. src/server/voice.ts: VOICE_DEFAULTS.voice becomes 'Charon'; SPEECH_STYLE becomes 'Calm, confident and friendly, at a natural pace.'. In tests/voice-speech-format.test.ts change only the expected 'Algieba' to 'Charon'.
2. src/core/voice-intents.ts, decisionQuestions: every double quote in `heard` becomes a single quote, and every run of whitespace or control characters one space, before it goes in `Heard: "…"`.

New test file tests/voice-intents-quote.test.ts: decisionQuestions('apri "triage"\n ora', { none: 'x' }).state is `Heard: "apri 'triage' ora"`; a plain phrase is unchanged.

Skills: tests

Files: src/server/voice.ts, src/core/voice-intents.ts, tests/voice-speech-format.test.ts, tests/voice-intents-quote.test.ts+
