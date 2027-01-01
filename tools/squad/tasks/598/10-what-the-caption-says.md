# 598 10: the caption says what is on screen

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/actions.ts (case `enter`, case `node`), src/app/voice/tools.ts (`enter_sub_tower`, `show`), src/app/store.ts (`enterTower`), src/app/voice/commands.ts lines 50-62 and `MOVE_IN`.
Reuse: `s.showLibrary(false)` as in the case `node`; `ws.towers`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598, review): with the library open, a node with no sub-tower is selected behind it. And a node whose `tower:` did not load (a missing or refused file) keeps the reference, so `enterTower` does nothing while the caption says "Sub-tower" and the agent is told it entered.

1. src/app/voice/actions.ts, case `enter`: the library closes also when the node has no sub-tower. A node whose tower is not in `ws.towers` is selected, like one with none, and the caption is `The sub-tower of <label> did not load`. The selection and the entry go in one function whose name says that the node is where the tower is entered from; the comment about the order goes.
2. src/app/voice/tools.ts, `enter_sub_tower`: the same case answers the error `The sub-tower of <label> did not load.` and moves nothing.
3. src/app/voice/commands.ts: `enter` is back in `FIXED_KINDS`, and `isFixed` leaves out an `enter` that names a node. The comment above `MOVE_IN` goes; the constant gets a name that says it, if it needs one.
4. tests/voice-enter.test.ts and tests/voice-tools.test.ts, appended: the library closes in both cases; the tower that did not load, by command and by tool, with the stack unchanged.

Files: src/app/voice/actions.ts, src/app/voice/tools.ts, src/app/voice/commands.ts, tests/voice-enter.test.ts, tests/voice-tools.test.ts
