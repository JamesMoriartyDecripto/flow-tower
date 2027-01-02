# 607 01: the tests hold on a busy machine

Rules: English only; edit only the files named in `Files:`; no new comments; change no expectation.
Read vitest.config.ts, e2e/fixtures.ts (`state`).
Reuse: `testTimeout` of vitest. Cases that name their own timeout keep it.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.

Why (#607): in the gates of this release, on a machine at twice its load, two unit tests passed the default 5 s (1.5 s each on their own) and one browser test passed the 10 s it gives the app to load. Nothing was wrong in the app.

1. vitest.config.ts: `testTimeout: 30_000`.
2. e2e/fixtures.ts, `state`: the wait for `__flowTower` goes from 10_000 to 30_000.

Files: vitest.config.ts, e2e/fixtures.ts
