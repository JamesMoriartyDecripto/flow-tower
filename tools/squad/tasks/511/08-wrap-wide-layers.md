# 511-08: a layer too wide to read on paper is drawn wrapped onto several rows

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/layout.ts (`OPTIONS`, `layoutLayer`, `layoutTower`), src/app/exportSvg.ts (`towerSvg`, `cellH`, the constants `PAD`, `TITLE_H`), src/app/doc/DocImages.ts, src/app/doc/DocView.tsx (`imagesOf`, `layoutsOf`), tests/doc-images.test.ts.
Verify: `run typecheck` and `run test` on tests/doc-images.test.ts and tests/layout.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511): ELK lays every layer out left to right on one line. On a landscape page (a 269 × 140 mm drawing box) a long chain shrinks until its node labels print under 6 pt: airline-support L03 `agents` prints at about 4.9 pt, fraud-desk `review` at 4.1 pt. Measured by the lead over the 371 layers of the examples: 18 print under 6 pt; ELK's wrapping (`elk.layered.wrapping.strategy: MULTI_EDGE` with `elk.aspectRatio: 1.9`) brings 17 of them over 6 pt. Wrapping every layer would change 218 layouts that already read well, so only the unreadable ones are wrapped, and only on paper: the 3D scene and the 3D figure keep the one-line layout.

1. src/app/layout.ts: `layoutLayer(layer, wrap = false)`; with `wrap` its layout options are `OPTIONS` plus `'elk.layered.wrapping.strategy': 'MULTI_EDGE'` and `'elk.aspectRatio': '1.9'`. Export `layoutWrapped(layer: ResolvedLayer): Promise<LayerLayout>` that calls `layoutLayer(layer, true)`. `layoutTower` is unchanged.
2. src/app/doc/DocImages.ts: export a pure `printedLabelPt(ll: LayerLayout): number`, the size in points of a 16-unit node label once the layer's bare drawing is fitted into a 269 × 140 mm box: with `W = max(480, ll.width / SCALE) + 64` and `H = 64 + ll.depth / SCALE + 12 + 64`, the result is `16 * min(269 / W, 140 / H) * 2.835` (export `PAD` and `TITLE_H` from exportSvg.ts and build `W` and `H` from them and from `cellH` rather than repeating 32 and 64, if that gives the same numbers). `docImages` becomes `async`: for a layer whose `printedLabelPt(layout.layers[l.index])` is under 7, the layer drawing uses a copy of the tower layout whose `layers[l.index]` is `await layoutWrapped(layer)`; every other drawing, the cover map and `towerIso` use the layout as given. src/app/doc/DocView.tsx `imagesOf` awaits `docImages`.

Append to tests/doc-images.test.ts (keep every existing case; existing calls to `docImages` now need `await`):
- `printedLabelPt` of airline-support's layer `agents` (from `layoutTower`) is under 7, and of its first layer is 7 or more.
- in `docImages` of airline-support at level 2, the drawing of layer `agents` has a viewBox whose width / height ratio is smaller than the ratio of `towerSvg(tower, layout, { layers: [index], bare: true, fluid: true, palette: PAPER })` for the same layer (the drawing wrapped); the drawing of the first layer equals that call with the `idPrefix` the document uses (unchanged).

Skills: tests

Files: src/app/layout.ts, src/app/exportSvg.ts, src/app/doc/DocImages.ts, src/app/doc/DocView.tsx, tests/doc-images.test.ts
