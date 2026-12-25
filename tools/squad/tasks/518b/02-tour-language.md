# 518b-02: a guided tour started by the decision model speaks the user's language

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/voice/decide.ts (toAction), src/app/voice/commands.ts (norm, the tour actions and their `lang`), src/app/voice/tour.ts (startTour), tests/voice-decide.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-decide-tour.test.ts and tests/voice-decide.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): toAction returns `{ kind: 'tour', op: 'start', said: text }` with no lang, and startTour defaults to English. "Portami in giro per la torre, raccontandomela." started an English tour (seen in the real app).

1. src/app/voice/decide.ts: a pure exported `tourLanguage(text: string): 'it' | 'en'`: 'it' when any word of norm(text) is one of il, lo, la, le, gli, un, una, per, di, del, della, nella, mi, fammi, fai, portami, raccontami, raccontandomela, spiegami, giro, torre, visita, panoramica, tutta, questa; else 'en'. The guided_tour case passes lang: tourLanguage(text).

2. tests/voice-decide.test.ts already exists: change only its guided_tour expectation (around line 73) to include `lang` with the value tourLanguage gives for that phrase. Item 1 and the new test file are already done in the working tree: keep that work.

New test file tests/voice-decide-tour.test.ts:
- tourLanguage: 'Portami in giro per la torre, raccontandomela.' and 'Facciamo una visita' → 'it'; 'Take me around the tower' and 'Show me around, please' → 'en';
- toAction with action guided_tour and the first phrase gives { kind: 'tour', op: 'start', said, lang: 'it' }.

Skills: tests

Files: src/app/voice/decide.ts, tests/voice-decide-tour.test.ts+, tests/voice-decide.test.ts
