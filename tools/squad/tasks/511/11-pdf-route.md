# 511-11: GET /api/pdf prints the document on the server and answers the file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/cli/printDoc.ts, src/cli/export.ts (`slug`, the default `out` name, `INSTALL_HINT`), src/cli/browser.ts, src/server/plugin.ts (lines 150-160: how `/api/workspace` is mounted; `hubUrlOf` for the bound port), src/server/guard.ts (`crossSite`), src/server/hub-views.ts and tests/hub-views.test.ts (a handler and its test with fake requests).
Verify: `run typecheck` and `run test` on tests/pdf-route.test.ts and tests/print-doc.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511): the PDF menu opens the document in a new tab and calls `window.print()`. The reader must pick "Save as PDF", Firefox and Safari drop the running header and the page numbers, and the result depends on the browser. The server already has what `flow-tower export` uses: this route prints the same page with the same checks and answers a file.

1. src/cli/printDoc.ts: move `slug` there from export.ts (export.ts imports it) and add `export function pdfFileName(towerId: string, level: 1 | 2 | 3 | 4): string`: `library-level4.pdf` for level 4, otherwise the name export.ts gives today (`<slug of the file name without .tower.yaml>-level<n>.pdf`); export.ts uses it for its default `out`. Also export `chromiumPrinter(timeoutMs: number): Printer`, with `type Printer = (url: string, facts: WorkspaceFacts) => Promise<PrintOutcome>` and `type PrintOutcome = { kind: 'ok'; bytes: Buffer } | { kind: 'failed'; failed: CheckResult[] } | { kind: 'no-browser'; reason: string }`: it imports `@playwright/test` dynamically (an import that throws gives `no-browser` with the install hint as reason), launches with `launchChromium` (null gives `no-browser`), opens one page, calls `printDocument`, and always closes the browser.
2. New src/server/pdf.ts: `export function pdfHandler(deps: { workspace: () => Workspace | undefined; origin: () => string; print: Printer })` returning a connect handler `(req, res) => void` for the mount `/api/pdf`. In order:
   - a cross-site request (`crossSite`) gets 403 `{ error: 'cross-site requests are refused' }`; a method other than GET gets 405 with `Allow: GET`.
   - query `level` must be `1`, `2`, `3` or `4`, else 400 `{ error: 'level must be 1, 2, 3 or 4' }`; query `doc` must be `library` with level 4, or a tower id that is a key of `workspace().towers` with level 1-3, else 404 `{ error: 'no such tower' }`. No workspace is a 404 too.
   - one print at a time: while one runs, answer 429 `{ error: 'a PDF is already being printed; try again in a moment' }` with `Retry-After: 5`. The flag is cleared in a `finally`.
   - the facts: `workspaceFactsOf(workspace, towerId, level)` (for `library` use the first project as `towerId`, as export.ts does); the url: `${origin()}/?doc=${encodeURIComponent(doc)}&level=${level}`; then `await print(url, facts)`.
   - `ok`: 200, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="<pdfFileName>"`, `Content-Length`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, body the bytes. `failed`: 422 `{ error: 'the document failed its checks', failed: [{ name, detail }] }`. `no-browser`: 501 `{ error: 'this server cannot print PDFs', reason, fallback: 'print' }`. A thrown error: 500 `{ error: 'printing failed' }` (log nothing that names a path).
   - JSON answers use `Content-Type: application/json` and `Cache-Control: no-store`.
3. src/server/plugin.ts: mount it right after `/api/file`: `server.middlewares.use('/api/pdf', pdfHandler({ workspace: () => state?.workspace, origin: () => <http://127.0.0.1:<bound port>, as hubUrlOf reads the port, without the configured url>, print: chromiumPrinter(120_000) }))`. Extract the port read into one small helper used by both `hubUrlOf` and this mount if that removes a copy.

New test file tests/pdf-route.test.ts (fake requests and responses as tests/hub-views.test.ts does; `print` is a fake that records its url):
- cross-site 403; POST 405; level `5` 400; unknown doc 404; `library` with level 2 is 404.
- a known tower at level 2 with a printer answering `ok`: 200, `application/pdf`, the disposition names `<slug>-level2.pdf`, the body is the bytes; the recorded url is the origin plus `/?doc=<encoded id>&level=2`.
- `failed` gives 422 with the failed names; `no-browser` gives 501 with `fallback: 'print'`; a printer that throws gives 500.
- two requests at once: the second gets 429 while the first's printer is still pending; after it resolves a third request is served.
- `pdfFileName('a/b/My Tower.tower.yaml', 3)` is `my-tower-level3.pdf`; `pdfFileName('x', 4)` is `library-level4.pdf`.

Skills: tests

Files: src/cli/printDoc.ts, src/cli/export.ts, src/server/pdf.ts+, src/server/plugin.ts, tests/pdf-route.test.ts+
