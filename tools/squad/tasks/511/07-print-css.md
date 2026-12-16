# 511-07: the document fits A4 at full scale: code that wraps, drawings that fill their page, tighter front matter

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/doc/doc.css, src/app/doc/DocFiles.tsx (`FileBlock`), src/app/doc/DocParts.tsx (`LayerBlock`, `LinkList`), e2e/doc-pdf.spec.ts (how a test opens the document page).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. Do not run the e2e suite: the lead runs it.

Why (#511): the files appendix has no style at all: `pre.file-text` keeps every line on one line, so a long line makes the page 1130 px (airline-support) to 1879 px (game-studio) wide on a 688 px A4 column, and Chromium shrinks the whole PDF to fit: every page printed at about three quarters of its size. Also: drawings were sized by their attributes (step 06 made them fluid, nothing sizes them yet); the document control table sits alone on a page; `→` in the link list is not in the fontsource latin subset, so it prints in a fallback face. Each rule below was tried on the real page by the lead (airline-support level 3, game-studio level 2).

1. src/app/doc/doc.css:
   - Replace `.cover .image.map { flex: 1 1 auto; min-height: 0; … }` and `.cover .image.map svg { … }` with `.cover .image.map { flex: 1 1 0; min-height: 0; display: flex; align-items: center; justify-content: center; margin-top: 14px; }` and `.cover .image.map svg { width: 100%; height: 100%; }`. In the print media rule for the cover band, `min-height: 70mm` becomes `min-height: 56mm`.
   - Replace `.layer-image svg { max-width: 100%; max-height: 150mm; width: auto; }` with `.layer-page:has(.layer-image) { height: calc(210mm - 26mm - 16mm - 2mm); display: flex; flex-direction: column; }`, `.layer-page .layer-image { flex: 1 1 0; min-height: 0; }` and `.layer-image svg { width: 100%; height: 100%; }`.
   - `.control-page { break-after: page; }` becomes `.control-page { margin-bottom: 10mm; }`, so the control table and the contents share a page.
   - Add `h2, h3, h4, h5, caption { break-after: avoid; }`, `p { orphans: 3; widows: 3; }` and `.cover .lead, .chapter-head p, .layer-page .lead, .node > p { hyphens: auto; }`.
   - Add the appendix: `.files-appendix { break-before: page; }`, `.file-entry { margin-top: 7mm; }`, `.file-entry h3 { font-size: 10pt; color: var(--ink); overflow-wrap: anywhere; margin: 0 0 1mm; }`, `.file-entry > p { margin: 0 0 2mm; font-size: 8.5pt; }`, `pre.file-text { font: 7.5pt/1.45 var(--mono); background: var(--zebra); border: .2mm solid var(--rule); border-radius: 2px; padding: 2.5mm 3mm; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }`, `.file-line { display: block; padding-left: 10mm; text-indent: -10mm; }`, `.file-no { display: inline-block; width: 8mm; margin-right: 2mm; text-indent: 0; text-align: right; color: var(--muted); }`.
   - Add `.arrow { display: inline-block; width: 1em; height: .7em; vertical-align: middle; color: var(--muted); }`.
2. src/app/doc/DocFiles.tsx, `FileBlock`: each `.file-line` span no longer ends with `{'\n'}` (the spans are blocks now, so the newline would print an empty line under each one). src/app/doc/DocParts.tsx, `LinkList`: the ` → ` between the two links becomes ` <svg className="arrow" viewBox="0 0 12 8" role="img" aria-label="to"><path d="M0 4h10M7 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg> ` (spaces kept on both sides).
3. e2e/doc-pdf.spec.ts, append one test `the printed page is no wider than an A4 column`: viewport `{ width: 688, height: 950 }`, load `/?doc=game-studio&level=3`, wait for `html[data-doc-ready="1"]` (READY_MS), `emulateMedia({ media: 'print' })`, then expect `document.documentElement.scrollWidth` to be at most 688; also expect the text of `main` not to contain `→`.

Skills: tests

Files: src/app/doc/doc.css, src/app/doc/DocFiles.tsx, src/app/doc/DocParts.tsx, e2e/doc-pdf.spec.ts
