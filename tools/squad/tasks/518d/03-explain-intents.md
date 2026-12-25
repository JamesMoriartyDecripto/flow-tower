# 518d-03: "explain this layer" starts a tour, and an objection to the last answer is not noise

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines (voice.ts is already over: add as little as possible there); never empty an existing test file, change only the assertions this task changes on purpose.
Read src/core/voice-intents.ts, src/app/voice/decide.ts, src/server/voice.ts ('/decide'), src/app/voice/voice.ts (the decide() call and where turn.reply is captioned), src/app/voice/commands.ts (the guided tour phrases), tests/voice-decide.test.ts, tests/voice-decide-route.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-explain-intents.test.ts, tests/voice-decide.test.ts, tests/voice-decide-route.test.ts, tests/voice-intents-quote.test.ts and tests/voice-tour-commands.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): from real use. "Explain this layer node by node" and "explain this tower" were answered in words with a still screen. "But I see one in the Files tab", said right after a wrong answer, scored 0.88 as "not for the app", because the decision model does not know what the app just said. The criteria below were measured on those phrases: use the exact text.

1. voice-intents.ts INTENTS, exact texts:
   - open_node_file: 'Open or show the files, links or Files tab of the selected node'
   - guided_tour: 'Explain, present or walk through the whole tower, all its layers'
   - explain_layer (new, after guided_tour): 'Explain, present or walk through one whole layer, or the nodes of a layer one by one'
   - ask_agent: 'A question, a comparison, an explanation of one node or file, an objection to what the app just said, or a request with several parts: needs a written answer'
2. decisionQuestions(heard, targets, last?): with last, the state is `The app just said: "<last>"\nHeard: "<heard>"`, both cleaned the same way (quotes, whitespace); without it, unchanged. Export MAX_LAST = 300.
3. server '/decide': optional `last`: a string of at most MAX_LAST characters, else 400; passed on.
4. decide.ts: `rememberReply(text)` keeps the last agent answer and its time in the module; decide() sends its first MAX_LAST characters as `last` when it is under 2 minutes old. With a `last`, an ignore is trusted from 0.8 instead of IGNORE_MIN 0.9 (never under the threshold). voice.ts calls rememberReply(turn.reply) where the reply is captioned.
5. toAction explain_layer: `{ kind: 'tour', op: 'start', said: text, lang, layer }`, layer = the index of a `layer_<n>` target that exists, else 'here'. tourLanguage: add livello, livelli, nodo, nodi, i, spiega, spieghi, raccontaci.
6. commands.ts: the Italian tour phrase also matches "fammi una panoramica della torre", "fammi una panoramica di questa torre", "panoramica della torre", each optionally followed by "e dei livelli" and/or "e dei nodi"; "panoramica" and "fammi una panoramica" alone keep showing the whole tower.

New test file tests/voice-explain-intents.test.ts: the state with and without last, quotes in last become single; the server refuses a last over MAX_LAST and forwards a good one; toAction for explain_layer with layer_3 (index 2), none ('here') and layer_99 ('here'); decide sends last after rememberReply and not after 2 minutes (fake timers); ignore at 0.85 is dropped with last and not trusted without; the phrases of item 6.

Skills: tests

Files: src/core/voice-intents.ts, src/server/voice.ts, src/app/voice/decide.ts, src/app/voice/voice.ts, src/app/voice/commands.ts, tests/voice-explain-intents.test.ts+, tests/voice-decide.test.ts (optional), tests/voice-decide-route.test.ts (optional)
