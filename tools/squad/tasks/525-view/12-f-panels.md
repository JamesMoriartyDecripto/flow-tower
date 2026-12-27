# 525-view 12f: panels that look like the rest of the app

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{trace.css,Details.tsx,EventDetails.tsx}, the rules of .panel, .topbar, .layernav, .controls and .btn in src/app/styles.css, how LayerNav in src/app/hud/Chrome.tsx uses .panel-scroll.
Verify: `run typecheck`, `run test` on tests/trace-words.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the panel covers the logo and has none of the spacing of the other panels.

1. trace.css and Details.tsx: `.trace-detail` sits under the top bar like .layernav: top 80px, left 14px, width 320px, padding 14px, its scrolling content in a child .panel-scroll as in LayerNav, so the corner marks stay put. h2 is 600 17px var(--ui) with 8px margins, h3 is 600 11px var(--display) in var(--orange), p has 4px margins. Its bottom is the top of the time bar plus 14px: both use one CSS variable `--trace-bar: 340px` on .trace.
2. Rows are easier to read: a phase row has its name in var(--amber) and its line in var(--dim) under it, a 6px padding, a hover background as in .layernav; the figures have the value first, large (600 16px var(--ui)), and the label small below it, two per line, and a value never repeats its label ("59", "model runs"). "Back" and "Whole job" look like links in var(--orange).

Files: src/app/trace/trace.css, src/app/trace/Details.tsx, src/app/trace/EventDetails.tsx (optional)
