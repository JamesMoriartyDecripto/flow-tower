# 527 01: the camera cases wait until the camera stands still

Rules: English only; edit only the file named below; TypeScript strict; no new comment. The file under Files must change: do not finish before all points are done.
Read e2e/camera.spec.ts, e2e/tower-info.spec.ts lines 118-142 (settledOffset, the same idea). All you need is here and in those files: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#527): "zoom is kept when moving to the next node of the same layer" fails about 1 time in 10. Measured in the app in 8 runs: the distance ends the same every time (difference 0.00), but 1.5 s after the keys the camera still glides, by up to 0.2 on a free machine and more on a busy one. The case reads it after a fixed 1.5 s.

1. A helper `settledCamera(page)`: polls until three reads of the distance and the x of the target, 250 ms apart, agree within 0.02, and returns the last one.
2. Every place of this file that waits a fixed time and then reads the distance or the target uses it in place of the fixed wait. A read that must see a change first polls for the change, then settles, so it cannot take the still camera from before the key.
3. The limits of the assertions stay as they are.

Files: e2e/camera.spec.ts
