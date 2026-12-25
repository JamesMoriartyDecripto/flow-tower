# 518j-01: an English "I" does not make the tour Italian

Rules: English only; edit only the files named below; no lint or type suppression; append new cases, never change the existing ones.
Read src/app/voice/decide.ts (ITALIAN_WORDS, tourLanguage) and tests/voice-tour-language.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-tour-language.test.ts, tests/voice-decide-tour.test.ts and tests/voice-explain-intents.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.

Why (#518): ITALIAN_WORDS holds 'i' (the Italian article), so "Can I get a tour of this tower?" starts a tour told in Italian.

1. Remove 'i' from ITALIAN_WORDS. Nothing else changes.
2. Append to tests/voice-tour-language.test.ts: tourLanguage of "Can I get a tour of this tower?" and "I want to see every node" is 'en'; of "Spiegami i livelli" and "Raccontami i nodi" is 'it'.

Files: src/app/voice/decide.ts, tests/voice-tour-language.test.ts
