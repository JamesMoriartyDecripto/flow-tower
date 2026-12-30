# 574 05: browser tests of the Analysis PDF

Rules: English only; edit only the files named below; TypeScript strict in the specs, but no TypeScript syntax inside `page.evaluate`; no new comment.
Read e2e/trace-data.ts, e2e/trace-helpers.ts, e2e/trace.spec.ts lines 1-60 and the test that opens a `.tower` file, e2e/doc-pdf.spec.ts lines 1-60, src/app/trace/AnalysisPdf.tsx, src/app/trace/print/AnalysisPrint.tsx, src/app/trace/print/handover.ts, src/core/analysis-query.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

A new spec, e2e/analysis-pdf.spec.ts, on the invented job of trace-data.ts through `mockTraces` (which answers the page and any tab of the same context only if the routes are on the context: add an optional way to route a context to trace-data.ts, if needed). `PROMPT` and `BODIES` may be exported.

1. The figures on paper are those on screen: read the text of every `.tile dd` in Analysis, then open `/?analysis=1&source=squad&project=demo-shop&job=42`, wait for `html[data-doc-ready="1"]`, and compare. The titles of the cards are the same too, in the same order.
2. No text of the records is on the page: no request goes to `/api/traces/text`, and `main` holds none of the texts in `BODIES`.
3. With `from=0&to=0.5` the sentence `This PDF covers part of the job` is on the page with `time 0%–50%`, and it is not there for the whole job.
4. Nothing is cut: in print media every `.card`, `.head` and `.tile` ends inside `main`, no `.card` is taller than 253 mm, no svg text ends past `main`; `page.pdf({ preferCSSPageSize: true, printBackground: true })` gives at least 2 pages (count `/Type /Page` as doc-pdf.spec.ts does) and holds a font (`/Font`), so its text is text and not a picture.
5. The button: a click on `PDF` in Analysis asks `/api/pdf` with the job, and with the hidden role and the search set on screen (read the url of the routed request), and saves the file named by the answer.
6. A server with no browser: `/api/pdf` answers 501 with `fallback: 'print'`; the message is shown, and `Print view` opens a tab whose address has `analysis=1` and `print=1`.
7. A job opened from a `.tower` file: the click opens a tab that shows the same tiles and calls `window.print` (stub it with an init script on the context), and no request to `/api/pdf` leaves.

Files: e2e/analysis-pdf.spec.ts+, e2e/trace-data.ts (optional), e2e/trace-helpers.ts (optional)
