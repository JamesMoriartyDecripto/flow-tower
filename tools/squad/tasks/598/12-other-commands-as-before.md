# 598 12: every other command answers as before

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them, except for the comments of item 3.
Read src/app/voice/commands.ts (`openedNode`, `enterRest`, `enterAction`, `parseCommand`, `parseTower`), tests/voice-enter.test.ts.
Reuse: `SUB_TOWER`, `subTowerFirst`, `best`, `nodeCandidates`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): step 11 made `openedNode` win for every phrase with an open verb. Compared with main on the example towers, "open the library" selects a node "Source library", "show me the map" a node with "map" in its name, "go to the top" a node, "show me the overview" a node. Those are commands.

1. src/app/voice/commands.ts: a node whose whole name follows an open verb is selected only when the phrase says sub-tower. Without those words the parser answers as on main. The doc comment of the private function `openedNode` goes, and its name says the rule.
2. src/app/voice/commands.ts: what `enterRest` reads is computed once for a phrase and used in both places, so the two can not disagree.
3. e2e/voice.spec.ts, the test of #598: the comments that repeat the next line go; the one on why the model calls are counted stays.
4. tests/voice-enter.test.ts, appended: in a tower with nodes named "Source library", "Library", "Map", "Research overview", "Hub", "Top", with the library closed and open, these answer what their command says: "open the library", "apri la libreria", "show me the map", "mostrami la mappa", "show me the overview", "apri l'hub", "open the hub", "go to the top", "vai in fondo". The cases of step 11 stay.

Files: src/app/voice/commands.ts, e2e/voice.spec.ts, tests/voice-enter.test.ts
