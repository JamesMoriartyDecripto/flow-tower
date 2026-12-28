# 551 01: the frame of a chart

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/chartParts.tsx, src/app/trace/Lanes.tsx lines 1-30, src/app/exportSvg.ts lines 24-32, src/app/trace/costRows.ts lines 1-65, src/app/trace/charts.css lines 60-100 and 270-400, tests/trace-cost.test.ts lines 1-64. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): Analysis becomes a board of charts drawn by our own code on the parts it has. Text in a chart must stay 13px at every width, so an SVG chart is drawn at the real width of its box, never scaled by a viewBox.

1. `useWidth` moves from Lanes.tsx to a new src/app/trace/useWidth.ts, with the width before the first measure as an argument (default 0); Lanes uses it as before.
2. chartParts.tsx, grown, not copied:
   - Card gains `wide?: boolean`, which adds the class `wide`.
   - Bar gains `onPick?: () => void` and `tip?: string`: with onPick the row is a `<button className="bar row" data-tip={tip}>`; without, it stays the div it is. Part gains `faded?: boolean`: the class `faded` on its `<i>`. Every other use of Bar stays as it is.
3. New src/app/trace/board/Chart.tsx:
   - `Chart({ label, height, children })`: a div `chart` measured with useWidth(720), holding `<svg role="group" aria-label={label} width={w} height={h}>` with no viewBox. `children` is `(width: number) => ReactNode`; `height` a number or a function of the width.
   - `Mark({ tip, onPick, children })`: a `<g className="mark" data-tip={tip} tabIndex={0} aria-label={tip}>`. With onPick: role `button`, class `mark pick`, and a click, Enter or Space (dotKey) calls it, with preventDefault on the key; without: role `img`. The app's one Tooltip already shows data-tip.
   - `Label({ x, y, text, anchor, tone, strong })`: an SVG text; tone `ink` (default, var(--white)) or `dim` (var(--dim)).
   - `fitText(text, px)`: `fit` of exportSvg.ts at 6.6 a character, and '' when px is under 24.
4. New src/app/trace/board/board.css, imported by Chart.tsx, every rule under `.trace-charts`: `.board` is a grid of 1 column, 2 from a container width of 900px (`@container analysis (min-width: 900px)`), gap 14px; `.board > .wide` spans all the columns; `.board > .card` has max-width none, a border of 1px var(--line-soft), padding 14px 18px; `.board .chart svg` has max-width none, height unset, overflow visible, font 500 13px var(--ui); `.mark` on hover and focus-visible takes `filter: brightness(1.25)`, and `outline: 2px solid var(--white)` when focus-visible; `.mark.pick` has cursor pointer; `.bar-track i.faded` has opacity 0.35 and an inset 1.5px box-shadow var(--error); `.board .bar-track` is 20px high.
5. charts.css: `--cost-green` becomes `--cost-pink: #d55181`; costRows.ts HUES: orange, cyan, pink, violet, yellow. Green is kept for what went well, so no agent takes it.
6. Tests in new tests/trace-board.test.ts, with renderToStaticMarkup: Chart draws at 720 before it is measured and passes that width on; a Mark with onPick is a button with its tip as its name, one without is an image; a Bar with onPick is a button; fitText cuts, and gives up under 24px. Update the hue tests in tests/trace-cost.test.ts.

Files: src/app/trace/useWidth.ts+, src/app/trace/Lanes.tsx, src/app/trace/chartParts.tsx, src/app/trace/board/Chart.tsx+, src/app/trace/board/board.css+, src/app/trace/charts.css, src/app/trace/costRows.ts, tests/trace-board.test.ts+, tests/trace-cost.test.ts
