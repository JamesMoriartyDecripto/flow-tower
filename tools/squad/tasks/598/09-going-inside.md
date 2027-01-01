# 598 09: "take me inside the writer" enters it

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts (`enterRest`, `enterAction`, `asEnter`), tests/voice-enter.test.ts.
Reuse: `enterRest`; the rule for "entra in X" with no "nodo", which keeps layers and projects as they are.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598, tried in the real app): "take me inside the writer" and "go down into the writer" select the node. The decision model knows they mean to enter, but the parser finds the name first, so the model is never asked.

1. src/app/voice/commands.ts: a verb that moves, followed by a word that means inside, is a wish to enter, as "entra in X" is. Verbs: vai, andiamo, scendi, portami, go, go down, step, take me, bring me. Inside: dentro, all interno, inside, into. With "questo nodo", "this node", "this one" or nothing after it, the selected node.
2. tests/voice-enter.test.ts, appended: "portami dentro al writer", "scendi dentro il writer", "vai all'interno del writer", "take me inside the writer", "go down into the writer", "step inside this one", "scendi dentro questo nodo" enter; "vai al writer", "take me to the writer" select; "vai dentro il secondo livello" focuses the layer; "cosa c'è dentro il writer?" does not enter.

Files: src/app/voice/commands.ts, tests/voice-enter.test.ts
