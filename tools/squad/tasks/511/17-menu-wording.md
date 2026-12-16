# 511-17: the menu says the truth to a remote viewer and in the static demo

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append only).
Read src/app/hud/pdfDownload.ts (`jobAfter`), src/app/hud/PdfMenu.tsx (`levelRow`), src/server/pdf.ts (the remote 403 answer), tests/pdf-download.test.ts.
Verify: `run typecheck` and `run test` on tests/pdf-download.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. Do not run the e2e suite: the lead runs it.

Why (#511, review of part B): a remote hub viewer gets 403 with `fallback: 'print'`, and the menu tells them "This server cannot print PDFs (remote viewer)". That is false: the hub can print, it refuses remote viewers. In the static demo the label button opens the print view, but its title still says "Download the PDF".

1. src/app/hud/pdfDownload.ts, `jobAfter`: as the first branch, a 403 whose body has `fallback: 'print'` gives `{ kind: 'fallback', level, message: \`This hub prints PDFs for its own machine only. ${SAVE_FROM_DIALOG}\` }`. Every other branch stays as it is.
2. src/app/hud/PdfMenu.tsx, `levelRow`: the label button's `title` is `STATIC ? 'Open the print view' : 'Download the PDF'`.
3. tests/pdf-download.test.ts: append one test: `jobAfter(3, 403, { error: 'PDF printing is for this machine only', reason: 'remote viewer', fallback: 'print' })` equals `{ kind: 'fallback', level: 3, message: 'This hub prints PDFs for its own machine only. Open the print view and save it from the print dialog.' }`.

Files: src/app/hud/pdfDownload.ts, src/app/hud/PdfMenu.tsx, tests/pdf-download.test.ts
