# 527 02: two camera cases read the camera before it has moved

Rules: English only; edit only the file named below; TypeScript strict; no new comment. The file under Files must change: do not finish before all points are done.
Read e2e/camera.spec.ts. All you need is here and in that file: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#527): after step 01 "zoom is kept when moving to the next node of the same layer" still failed 1 time in 4, with a difference of 22.8. `settledCamera` right after the `+` keys found the camera still because it had not started to move: it returned about 34.7, the distance before the zoom, and the zoom ends near 11.9.

1. That case: read the settled camera before the four `+` keys (in place of the fixed 1500 ms wait and its comment). After the keys, poll `(await settledCamera(page)).distance` until it is less than 0.6 of that first distance, with the message 'closer after zooming in'. Only then read `zoomed` from the settled camera.
2. "coming back from a nested tower aims at the node that opened it": read the settled camera before the node is selected. After the selection, poll until the distance of the settled camera is less than 0.8 of that first distance, with the message 'closer after selecting'. Only then read `opened`.
3. The limits of the existing assertions stay as they are, and so does `settledCamera`.

Files: e2e/camera.spec.ts
