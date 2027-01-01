# 598 05: the voice agent enters the sub-tower of a named node

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/tools.ts lines 35-65, 88-132 and the case `navigate`, tests/voice-tools.test.ts.
Reuse: `NODE`, `nodeOf`, `show`, `leaveTrace`, `s.enterTower`, all in tools.ts or the store.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): `enter_sub_tower` (src/app/voice/tools.ts:366) works on the selected node only, so the agent needs two calls and often stops at the first.

1. src/app/voice/tools.ts: the tool `navigate` takes an optional `node` (`NODE`), used by `enter_sub_tower` only, and its description says so in one short sentence. The case uses `nodeOf`; the node is shown and then its tower entered. Errors: no such node, or `<label> has no sub-tower.` The answer adds the name of the tower entered.
2. tests/voice-tools.test.ts, appended: a named node, the selected node, a node with no sub-tower, a name that is nobody's, and `node` given with another `to` changes nothing.

Files: src/app/voice/tools.ts, tests/voice-tools.test.ts
