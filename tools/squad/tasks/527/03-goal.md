# 527 03: the zoom case compares where the camera is going

Rules: English only; edit only the file named below; TypeScript strict; no new comment. The file under Files must change: do not finish before all points are done.
Read e2e/camera.spec.ts. All you need is here and in that file: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#527): "zoom is kept when moving to the next node of the same layer" still fails 2 times in 10, by 1.1 and 1.6. In the app the goal of the camera is the same before and after in 16 runs of 16 (at most 0.01 apart). On a busy machine frames stop for a while, so three equal reads of the moving camera do not prove that it has arrived. The controls know their goal: `getPosition(out, true)` and `getTarget(out, true)` give the end of the movement, whatever the frames do. `out` must be a three.js Vector3; clone one from the page: `three.get().camera.position.clone()`.

1. A helper `goalDistance(page)`: in the page, the distance between those two end points.
2. The zoom case uses it for every read: the first distance, taken after polling until the goal has changed from the one before the node was selected (the first selection is framed about 350 ms later); the poll after the four `+` keys (less than 0.6 of the first); `zoomed`; and the last read. The last read must come after the camera has been aimed at the neighbour: poll until the goal target x or z differs from the one before the key, then compare the distance.
3. The limit of the assertion stays 0.5. The other cases and `settledCamera` stay as they are.

Files: e2e/camera.spec.ts
