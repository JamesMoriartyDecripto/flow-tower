# 533 04: the arithmetic of a layer that slides

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/barModel.ts, tests/trace-bar.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): the lanes will be drawn once, three times as wide as the view, and slid by CSS while the person scrolls. This step is the pure part.

1. barModel.ts: `drawnRange([a, b])`: the range with one more width of itself on each side, kept inside 0..1.
2. `drawnStill(drawn, range)`: true when the range is inside drawn (with a tolerance of 1e-9) and its width is at least a sixth of drawn's.
3. `layerStyle([d0, d1], [a, b])`: `{ width, x }`: the width of the layer in % of the lane, (d1-d0)/(b-a)*100, and its shift in % of the layer's own width, -(a-d0)/(d1-d0)*100.
4. Tests in tests/trace-lanes.test.ts: drawnRange in the middle and at both ends; drawnStill inside, outside and at the zoom limit; for three ranges, a point p of the axis lands at the same share of the lane whether it is placed by the range or by the layer: x of the layer plus its place in it.

Files: src/app/trace/barModel.ts, tests/trace-lanes.test.ts+
