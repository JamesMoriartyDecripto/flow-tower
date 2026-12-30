# 11 07: a request the page cancels itself is not a failure

Rules: English only; edit only the file named below; plain JavaScript; no new comment.
Read scripts/check-pack.js, the function `openApp`.
Verify: `run typecheck`, `run test tests/check-pack.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): React's strict mode mounts the app twice in development, so its first `/api/hub/me` is cancelled by the page's own `AbortController` 1.7 s after opening. Measured: `net::ERR_ABORTED`, long before the browser closes.

1. The `requestfailed` listener ignores a request whose `failure()?.errorText` is `net::ERR_ABORTED`. Every other failure and every answer of 400 or more still counts.

Files: scripts/check-pack.js
