# 598 07: more ways to say it, and names that hold a command word

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts whole, tests/voice-enter.test.ts, src/app/voice/tools.ts (case `navigate`).
Reuse: `enterRest`, `enterAction`, `subTowerFirst`, `ENTER_FILLER`, `STOP`, `VERBS`, `like`, all in commands.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): 39 phrases were tried on the parser of step 06, with a node "Ebook" that has a sub-tower. These do not do what they say:

| Said | Now | Wanted |
|---|---|---|
| "voglio entrare nel nodo ebook", "i want to enter the ebook node", "let's go into the ebook node" | selects the node | enters it |
| "voglio entrare nella sottotorre di ebook" | unknown | enters it |
| "portami nella sottotorre di ebook", "mostrami la sottotorre di ebook", "take me into the sub-tower of ebook" | selects the node | enters it |
| "show me the sub-tower of ebook" | opens the project ebook-studio | enters it |
| "mostrami la sottotorre", "entra dentro la sottotorre" | unknown | enters the selected node |
| "entra nella torre di questo nodo", "enter the tower of this node" | unknown | enters the selected node |
| "entra nella sottotorre di map builder", "enter the sub-tower of map builder" (a node "Map builder") | the map view | enters it |
| "entra nella sottotorre di library overview" (a node "Library overview") | the overview | enters it |
| "entra nella libreria" | enters a node "Librarian" | the library |

1. src/app/voice/commands.ts: each line of the table, in both languages. A phrase that says "sub-tower" or "node" after a verb that enters is read before the library, overview, map and view shortcuts, which match a word anywhere. The verbs that show or take (mostrami, portami, show me, take me) enter only when the phrase says sub-tower: "mostrami il nodo ebook" and "portami al nodo ebook" select, as today. The file stays under 400 lines.
2. src/app/voice/tools.ts, `enter_sub_tower`: with no `node` and nothing selected the error is `No node is selected: name one.`; with a name nobody has it stays as it is.
3. tests/voice-enter.test.ts, appended: the table, and next to it what must not change: "mostrami il nodo ebook", "portami al nodo ebook", "apri il nodo ebook" select; "non entrare nel nodo ebook" and "come entro nella sottotorre di ebook?" do not enter; "mostra la mappa", "panoramica", "libreria", "entra nel progetto dev squad", "entra nel secondo livello" as today. tests/voice-tools.test.ts: the new error.

Files: src/app/voice/commands.ts, src/app/voice/tools.ts, tests/voice-enter.test.ts, tests/voice-tools.test.ts
