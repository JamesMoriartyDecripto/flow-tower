# 527-04: the wait for a still camera watches all three axes

Rules: English only; edit only the file named below; TypeScript strict; no new comment.
Read `settledCamera` in e2e/camera.spec.ts.
Reuse: `spread` and `reads`, already in that function.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#527): the wait compares only `distance` and `x`, but the last case of the file compares x, y and z. A camera still moving along y or z would count as still.

1. In `settledCamera`, the largest spread also takes `y` and `z`, in the same way as `x`. The limit stays 0.02.
2. Its doc comment says "agree on distance and target" instead of "agree on distance and x".

Files: e2e/camera.spec.ts
