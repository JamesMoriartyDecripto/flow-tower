# 525-view 19a: the analysis reads as cards

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,chartParts}.tsx, src/app/trace/trace.css, the rules of .panel, .panel-scroll and .btn in src/app/styles.css.
Verify: `run typecheck`, `run test` on tests/trace-charts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the analysis is one column of unstyled text, each chart as wide as the window with letters 40px high, the panel has no padding, and "What stands out" is written twice.

1. New src/app/trace/charts.css, imported by Analysis.tsx. Every rule that starts with `.trace-charts` moves there from trace.css, then: `.trace-charts .panel-scroll` has padding 0 18px 18px; `.jump` is sticky at the top with background var(--panel-solid), padding 10px 0, a bottom border var(--line-soft) and z-index 2, its buttons with a 1px var(--line) border, padding 4px 8px; `h1` is 600 14px var(--display), margin 20px 0 10px, uppercase, var(--orange); `.cards` is a grid of repeat(auto-fit, minmax(min(100%, 400px), 1fr)) with gap 24px 36px and align-items start; `.card` has min-width 0; `.card h2` 600 16px var(--ui), margin 0; `.card > p` margin 3px 0 12px, var(--dim); `.card svg` width 100%, height auto, display block, its text 500 12px var(--ui); `.row` a full-width left-aligned button with no border, padding 6px 0, that lights up on hover; `table` with border-spacing 0, 13px, cells left aligned with padding 3px 12px 3px 0, th in var(--dim); `.scroll-x` overflow-x auto; `.legend-key` a wrapping flex row with gap 4px 14px and margin 8px 0; `section` has scroll-margin-top 56px.
2. In Analysis.tsx each section keeps its h1 and wraps its content in `<div className="cards">`. Card's `title` becomes optional, and the cards under "What stands out" and "What went wrong, and when?" have none, so each heading is written once. The Overview shows its figures at once, before the bar, not inside "Show as a table".

Files: src/app/trace/charts.css+, src/app/trace/trace.css, src/app/trace/Analysis.tsx, src/app/trace/chartParts.tsx, tests/trace-charts.test.ts (optional)
