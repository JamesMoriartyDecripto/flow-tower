# 598 01: the action "enter" can name a node

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts lines 17-50, src/app/voice/actions.ts (`execute`, cases `node` and `enter`), src/app/store.ts (`select`, `enterTower`), tests/voice-trace-commands.test.ts (how `execute` is tested).
Reuse: `findNode`, `s.select`, `s.enterTower`, already used in actions.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): by voice only the sub-tower of the selected node can be entered, because the action carries no node.

1. src/app/voice/commands.ts: `{ kind: 'enter' }` becomes `{ kind: 'enter'; node?: string }`, where `node` is a node key of the tower on screen.
2. src/app/voice/actions.ts, case `enter`: the node is the one of the action, else the selected one.
   - no node in the action and none selected: caption `Select a node, or name it`
   - a node with no sub-tower: the node is selected, its layer focused, and the caption is `<label> has no sub-tower`. This replaces the text `No sub-tower here`
   - a node with a sub-tower: the library closes if open, the node is selected and then its tower entered, so that going back returns to it; the caption is the name of the tower, as today
   - a key that is not in the tower: `NOT_UNDERSTOOD`
3. tests/voice-enter.test.ts (new), on the library `examples/dev-squad`: node `specialists.coder` has the sub-tower `dev-squad/towers/runner-loop.tower.yaml`, `intake.triage` has none. Cases: each line above; the store's `stack` and `selected` after each; `owners` records the node entered from, when it was named and another one was selected.

Files: src/app/voice/commands.ts, src/app/voice/actions.ts, tests/voice-enter.test.ts+
