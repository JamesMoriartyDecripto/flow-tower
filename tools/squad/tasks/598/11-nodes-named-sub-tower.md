# 598 11: a node whose name says "sub-tower" is still selected by name

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts (`FIXED_KINDS`, `enterRest`, `subTowerFirst`, `enterAction`, `score`, `nodeCandidates`), src/app/voice/actions.ts (`enterFromNode`), src/app/voice/tools.ts (`show`, `enter_sub_tower`), tests/voice-enter.test.ts.
Reuse: `score`, `nodeCandidates`, `towerPath`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598, review): with nodes named "Sub-tower" and "Sub-tower builder", "vai al sub tower", "mostrami sub tower builder" and "apri sub tower builder" enter, while they name the node. On main they select it.

1. src/app/voice/commands.ts: after a verb that only opens, shows or goes, the words that follow are first compared with the names of the nodes on screen: when they are the whole name of one, the phrase selects it as on main. "Mostrami la sottotorre", "apri la sottotorre di X" and the verbs that enter stay as they are, also in a tower with such nodes, unless a node has exactly that name.
2. src/app/voice/commands.ts: the doc comment of `FIXED_KINDS` says that `enter` counts only when it names no node.
3. src/app/voice/actions.ts: the doc comment of `enterFromNode`, a private function, goes.
4. src/app/voice/tools.ts, `enter_sub_tower`: a node of another tower that `towerPath` cannot reach answers the error `<tower name> is not reachable from the library.` and moves nothing.
5. Tests appended for 1 and 4, in tests/voice-enter.test.ts and tests/voice-tools.test.ts.

Files: src/app/voice/commands.ts, src/app/voice/actions.ts, src/app/voice/tools.ts, tests/voice-enter.test.ts, tests/voice-tools.test.ts
