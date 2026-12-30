# 580 01: a browser test that opens two calls of one run in a row

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read e2e/trace-data.ts, e2e/trace.spec.ts lines 1-135, src/app/trace/ReplayFeed.tsx, src/app/trace/feedModel.ts.
Reuse: `HASH`, `BODIES`, `row` and `text` in e2e/trace-data.ts; `openTrace` in e2e/trace-helpers.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you; the new one is expected to fail until step 02.
Skills: tests

Why (#580): in Trace, a click on a second call of the same run changes the title but leaves the texts of the first call under Sent and Answer. This step only adds the test that shows it.

1. trace-data.ts: the row `ev-tool-1` gets an `input` and an `output`. A new row `ev-tool-2` (`kind` tool, minute 8, run `run-build-1`, name `read_file`, `data: { target: 'src/basket.ts' }`) gets its own `input` and `output`. Use hashes 5, 6, 7, 8 and add their bodies to `BODIES`:
   - 5: `JSON.stringify({ path: 'src/cart.ts', content: 'export const total = 1;\nexport const tax = 2;\n' })`
   - 6: `Edited src/cart.ts\n  1 line changed`
   - 7: `JSON.stringify({ path: 'src/basket.ts' })`
   - 8: `export const basket = [];\n  // indented line`
2. trace.spec.ts, after the test "the next run shows its own prompt, not the one before": a test named "the next call of a run shows its own texts, with This call in view". A click on a feed row moves the replay to that moment and the feed drops the later rows, so the later call is opened first. The test opens the trace, clicks the feed row of the call on `src/basket.ts`, and expects `export const basket = [];` visible in `.trace-detail`. It scrolls `.trace-detail .panel-scroll` to its bottom (plain JavaScript in `evaluate`), clicks the feed row of the call on `src/cart.ts`, and expects `Edited src/cart.ts` visible in `.trace-detail`, no `export const basket` there, and the heading `This call` in the viewport (`toBeInViewport`). Choose the feed rows inside the region `Replay feed` by their text, as feedModel.ts builds it.

Files: e2e/trace-data.ts, e2e/trace.spec.ts
