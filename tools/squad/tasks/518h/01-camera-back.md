# 518h-01: coming back from a nested tower, the camera lands on the selected node

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never empty an existing test file, append new cases.
Read src/app/scene/hudFrame.ts (the last effect, "Selecting a node"), src/app/scene/Tower.tsx (Stack: spacing, height, layerY, lensTarget, useHudFrame), src/app/scene/lens.ts, e2e/camera.spec.ts, e2e/fixtures.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. The e2e spec cannot be run here: say so in the gaps.

Why (#518): measured on the real app, selecting a node of layer 2 of 9 aims the camera at y 21.04; entering its nested tower and coming back aims it at y 1.31, with the same x, z and distance, so the node is off screen. The new Stack starts collapsed (`spacing` 0.02) and spreads for about 1.5 s, but the selection effect reads `group.matrixWorld` 350 ms after mount and aims at where the layer is mid-animation.

1. lens.ts: export a pure `layerRest(i, explode, view, n, w, d)` giving the world { x, y, z } where layer i comes to rest with nothing hovered: lensTarget(i, explode, undefined, view, n, w, d), plus in tower view the centering offset ((n - 1) * LAYER_GAP * explode) / 2 on y.
2. hudFrame.ts: useHudFrame gets a fourth parameter `restOf: (i: number) => { x: number; y: number; z: number }`. The selection effect sets `world` to rest.x + box.x, rest.y + 0.2, rest.z + box.z, instead of applying group.matrixWorld. Everything else in it stays, the `group?.visible` check included. contentExtent is not changed.
3. Tower.tsx: pass restOf built from layerRest with the current explode, view, n, width, depth. The effect must read the values of the render that selected the node.

Tests: new tests/lens-rest.test.ts: in tower view the first and last layers are symmetric around 0, consecutive layers are LAYER_GAP * explode apart, and map view equals lensTarget. Append to e2e/camera.spec.ts a test "coming back from a nested tower aims at the node that opened it": open DEV, take from the store the first node with `tower` in the layer farthest from the middle of the stack, focus its layer and select it, wait 2500 ms, read the target's x, y and z, call enterTower on its tower, wait 2500 ms, press Backspace, wait 2500 ms, and expect x, y, z within 0.5 of the first reading and the node selected. The `camera` helper there returns only distance and x: add y and z.

Skills: tests

Files: src/app/scene/lens.ts, src/app/scene/hudFrame.ts, src/app/scene/Tower.tsx, tests/lens-rest.test.ts+, e2e/camera.spec.ts
