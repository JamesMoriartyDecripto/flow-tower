# 511-06: document drawings scale to their box, with ids unique in the page

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/exportSvg.ts (`SvgOptions`, `towerSvg`), src/app/doc/DocImages.ts, src/app/App.tsx (the fragment after the Canvas), tests/export.test.ts, tests/doc-images.test.ts.
Verify: `run typecheck` and `run test` on tests/export.test.ts and tests/doc-images.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511): `towerSvg` writes fixed `width` and `height` attributes, so in the document a drawing can shrink to its box but never grow: the cover map of airline-support drew at 463×300 px in a 1280 px box. Every inline drawing also defines the same marker ids (`arrow-flow`, `arrow-call`…), so one HTML page holds many elements with one id, and every `marker-end="url(#arrow-…)"` resolves to the first drawing's marker.

1. src/app/exportSvg.ts, `SvgOptions`: add `fluid?: boolean` (the root `<svg>` gets no `width` and no `height` attribute, only the viewBox, so CSS sizes it) and `idPrefix?: string` (default `''`; prepended to every marker id and to every `url(#…)` reference to it, so `idPrefix: 'l3-'` gives `id="l3-arrow-flow"` and `marker-end="url(#l3-arrow-flow)"`). Without these options the output is byte-for-byte what it is today. src/app/doc/DocImages.ts: every `towerSvg` call passes `fluid: true`; the cover map passes `idPrefix: \`cover-${slug(doc.towerId)}-\`` and each layer drawing `idPrefix: \`${slug(l.id)}-\`` (`slug` from exportSvg.ts).
2. src/app/App.tsx: the HUD is wrapped in a `<>…</>` fragment that is itself a child of the component's outer fragment; remove the inner `<>` and its `</>` and keep the children as they are.

Tests, append to tests/export.test.ts (keep every existing case):
- `towerSvg(tower, layout, { fluid: true })` has a root `<svg` with `viewBox` and no `width=` or `height=` attribute; without `fluid` the root still has both.
- with `idPrefix: 'p-'` every `id="…arrow-…"` starts with `p-` and every `url(#` is followed by `p-`; without it the output equals the output of a call with `idPrefix: ''`.
Append to tests/doc-images.test.ts (keep every existing case):
- the marker ids of all drawings `docImages` returns (covers and layers together) are unique.

Skills: tests

Files: src/app/exportSvg.ts, src/app/doc/DocImages.ts, src/app/App.tsx, tests/export.test.ts, tests/doc-images.test.ts
