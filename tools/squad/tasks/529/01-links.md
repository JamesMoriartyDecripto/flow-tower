# 529 01: links in the theme colour

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/styles.css lines 1-60 and 250-260, src/app/themes.ts, tests/themes.test.ts if it exists. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): a link with no rule of its own takes the browser's dark blue, unreadable on the panels (the GitHub link in the Trace details).

1. styles.css, near the base element rules: `:where(a) { color: var(--live-run); text-underline-offset: 2px; }` and `:where(a:hover) { color: var(--white); }`. `:where` keeps every link that has its own colour as it is.
2. A test in tests/link-colour.test.ts: every theme's `live.run` has a contrast of at least 4.5 to 1 on that theme's `bg` (compute the WCAG relative luminance in the test from the hex values), and styles.css holds the `:where(a)` rule with `var(--live-run)`. If a theme fails the contrast, do not change the theme: list it in Known gaps and leave it out of the test by name.

Files: src/app/styles.css, tests/link-colour.test.ts+
