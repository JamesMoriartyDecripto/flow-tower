# 518-07: on Auto, a transcript in another script suggests picking the language

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/voice/voice.ts (transcribe, tailHinted, flash), src/app/voice/noise.ts (isHallucination), tests/voice-noise.test.ts (style).
Verify: `run typecheck` and `run test` on tests/voice-language-hint.test.ts and tests/voice-noise.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): with Spoken language on Auto, Whisper sometimes writes a short Italian command in Arabic or another script. The user sees nonsense and does not know a setting fixes it.

1. src/app/voice/noise.ts: export `otherScript(text: string): boolean`: true when the text has at least one letter (\p{L}) and none of its letters is Latin (\p{Script=Latin}).
2. src/app/voice/voice.ts: a module flag `languageHinted`, reset where tailHinted is reset. In transcribe(), after the echo and noise check, when the language preference is 'auto', otherScript(text) is true and the flag is off: set it and flash('Heard another language? Pick yours in Settings > Voice > Spoken language.'). The transcript is still handled as before.

New test file tests/voice-language-hint.test.ts: otherScript is true for 'افتح', 'Привет', '你好 123'; false for 'apri il triage', 'perché', 'apri افتح', '123', '' and '…'.

Skills: tests

Files: src/app/voice/noise.ts, src/app/voice/voice.ts, tests/voice-language-hint.test.ts+
