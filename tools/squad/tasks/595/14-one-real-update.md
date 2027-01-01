# 595 14: one real update in the package check

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep.
Read scripts/check-pack.js: the helper `updatesItself` and its two steps.
Reuse: what is there; this step only removes.
Verify: `run check`; then `finish` with the output and a `Known gaps:` line. The lead runs `npm run check:pack`.

Why (#595): both cases pass on Linux, macOS and Windows, but on Windows each takes more than 5 minutes and the job went from 4 to 15 minutes, with a limit of 20. The update started from inside the package folder is the harder case and covers the other.

1. scripts/check-pack.js: only the step `a global install updates itself from inside its own folder` stays. The helper, now with one caller, becomes the body of that step.

Files: scripts/check-pack.js
