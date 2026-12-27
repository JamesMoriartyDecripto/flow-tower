# 532 18: the drag test takes the middle of the range

Rules: English only; edit only the file named below; no new comment. Read e2e/trace.spec.ts lines 317-350 only.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#532): the test `a phase opens on click` narrows the range with 30 key presses to about 5 pixels, so its press lands on a grip, not on the range. A click on the phase already narrows the range to that phase, which is wide enough.

1. Remove the grip, its focus and the 30 `ArrowLeft` presses. Nothing else changes.

Files: e2e/trace.spec.ts
