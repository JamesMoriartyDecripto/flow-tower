# 598 04: the decision model can enter a sub-tower

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/core/voice-intents.ts, src/app/voice/decide.ts (`targetAction`, `toAction`), tests/voice-decide.test.ts.
Reuse: `targetAction`, `BOTH_NEEDED`, `NO_TARGET`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): a phrase the parser does not know goes to the decision model, whose list of actions has none that enters.

1. src/core/voice-intents.ts: `INTENTS` gets `enter_sub_tower`: 'Go inside, enter or open the sub-tower (the tower inside a node) of the selected node, or of a named one'. It joins `BOTH_NEEDED`: a wrong node would change the tower on screen.
2. src/app/voice/decide.ts, `toAction`: a node target gives `{ kind: 'enter', node: <key> }`, `NO_TARGET` gives `{ kind: 'enter' }`, a layer or an unknown target gives undefined.
3. tests/voice-decide.test.ts, appended: the three cases; the probability is the lower of the two; through `hear`, a sure answer on `specialists.coder` opens its tower and an unsure one does not.

Files: src/core/voice-intents.ts, src/app/voice/decide.ts, tests/voice-decide.test.ts
