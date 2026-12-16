# 511-01: the document page and the reports print with the brand fonts, on every machine

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/doc/DocView.tsx (imports only), src/app/doc/Mark.tsx, src/app/doc/doc.css (the `:root` and `body` rules), src/report/html.ts, src/report/report.css.ts, src/app/mountApp.tsx (lines 1-10: how the app imports @fontsource faces).
Verify: `run typecheck` and `run test` on tests/report-fonts.test.ts and tests/report-html.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511): the document page imports only `@fontsource/orbitron/800.css` (src/app/doc/Mark.tsx). doc.css asks for Rajdhani and JetBrains Mono, but nothing on that page loads them, so the PDF falls back to whatever the machine has (LiberationSans on Linux). The report engine (src/report/html.ts) prints through `page.setContent` and declares no `@font-face` at all, so `examples/report-studio/output/security.pdf` embeds LiberationSans and DejaVuSans. Body text is also weight 400, a face neither page loads; print body text uses Rajdhani 500.

1. src/app/doc/DocView.tsx: next to `import './doc.css';` import the faces the document uses, in this order: `@fontsource/rajdhani/500.css`, `@fontsource/rajdhani/600.css`, `@fontsource/rajdhani/700.css`, `@fontsource/jetbrains-mono/400.css`, `@fontsource/jetbrains-mono/700.css`, `@fontsource/orbitron/800.css`. In src/app/doc/doc.css, rule `body`, add `font-weight: 500;`.
2. New src/report/fonts.ts, Node only: export `fontFacesCss(): string`. It reads these woff2 files with `createRequire(import.meta.url).resolve` and `readFileSync`, and returns one `@font-face{font-family:"<family>";font-style:normal;font-weight:<w>;font-display:block;src:url(data:font/woff2;base64,<…>) format("woff2")}` rule per face, in this order: `@fontsource/rajdhani/files/rajdhani-latin-500-normal.woff2` (Rajdhani 500), `…-600-…` (600), `…-700-…` (700), `@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2` (JetBrains Mono 400), `…-700-…` (700), `@fontsource/orbitron/files/orbitron-latin-800-normal.woff2` (Orbitron 800). Compute the string once and return the same string on later calls. In src/report/html.ts, put `fontFacesCss()` first inside the `<style>` element, before `REPORT_CSS`.
3. src/report/report.css.ts: the `body` rule gets `font-weight: 500`. Replace every font stack that does not start with a brand face: `"Segoe UI", system-ui, sans-serif` in `@top-right` becomes `"Rajdhani", sans-serif`; every bare `monospace` stack (the `@bottom-right` page number, `code`, any other) becomes `"JetBrains Mono", monospace`.

New test file tests/report-fonts.test.ts:
- `fontFacesCss()` holds six `@font-face` rules, each with `data:font/woff2;base64,`; families and weights are exactly Rajdhani 500, 600, 700, JetBrains Mono 400, 700, Orbitron 800.
- two calls return the identical string.
- `renderReport` of the smallest document the existing tests build (copy how tests/report-html.test.ts builds one) contains `@font-face` before the first `body {` or `body{`.
- `REPORT_CSS` does not contain `Segoe UI`, and every `font:` or `font-family:` declaration in it that names `monospace` names `"JetBrains Mono"` first.

Skills: tests

Files: src/app/doc/DocView.tsx, src/app/doc/doc.css, +src/report/fonts.ts, src/report/html.ts, src/report/report.css.ts, +tests/report-fonts.test.ts
