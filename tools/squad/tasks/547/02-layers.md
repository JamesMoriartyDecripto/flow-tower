# 547 02: the Layers panel uses the height that is free

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/hud/Chrome.tsx (LayerNav, Legend), src/app/App.tsx lines 80-100, src/app/styles.css lines 94-111 and 284-290, src/app/hud/phone.css, e2e/layout.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the whole unit suite; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#547): the Layers panel stops 290 px above the bottom whatever the height of the panel with the node types below it. A tower with many layers scrolls while there is empty space between the two.

1. App.tsx: LayerNav and Legend share a wrapper `<div className="left-column">`, drawn when either was drawn before.
2. styles.css: `.left-column` is placed at top 80px, left 14px, bottom 14px, width 240px, a flex column with a gap of 14px and pointer-events none; its two panels have pointer-events auto, stay positioned for their corners, and lose their own top, left, bottom and max-height. The Layers panel grows with its content and shrinks first (`flex: 0 1 auto`, min-height 120px); the legend keeps its height (`flex: none`, max-height 260px) and stays at the bottom (`margin-top: auto`).
3. phone.css: on a phone the wrapper is `display: contents` and its panels are `position: absolute` again, so the sheets work as before. `.hud > *` sets pointer-events auto: the wrapper needs a selector that wins over it.
4. LayerNav: when the focused layer changes, its button is scrolled into view inside the panel (`block: 'nearest'`), so moving with the keys never loses it.
5. e2e/layout.spec.ts: with the tower BIG at 1440x900 and 1366x768: the Layers panel's list either shows every row, or the space between it and the legend is at most 16 px; after a press on the Edges tab the same holds; focusing the last layer with the keys shows its row inside the panel. The cases on overlaps stay as they are.

Files: src/app/App.tsx, src/app/hud/Chrome.tsx, src/app/styles.css, src/app/hud/phone.css, e2e/layout.spec.ts
