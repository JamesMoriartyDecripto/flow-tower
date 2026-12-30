# 574 03: the PDF button of Analysis, and a job opened from a file

Rules: English only; edit only the files named below; TypeScript strict; no new comment except a one-line doc comment on an exported function.
Read src/app/hud/PdfMenu.tsx, src/app/hud/pdfDownload.ts, tests/pdf-download.test.ts, src/app/trace/Analysis.tsx, src/app/trace/opened.ts, src/app/trace/Share.tsx lines 100-200, src/app/trace/print/AnalysisPrint.tsx, src/core/analysis-query.ts, src/app/trace/charts.css lines 1-60.
Verify: `run typecheck`, `run test tests/pdf-download.test.ts`, `run test tests/analysis-handover.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: design, tests

Why (#574): Analysis gets the download the tower already has, with one copy of the code that asks the server, waits, saves and explains a failure.

1. pdfDownload.ts: `PdfJob` no longer knows about levels: it becomes `PdfJob<T>` with `target: T` in place of `level`, and `jobAfter(target, status, body)`. The messages stay as they are.
2. New src/app/hud/usePdfDownload.ts: a hook `usePdfDownload<T>()` with what PdfMenu.tsx does today: `{ job, status, busy, download(target, query, fallbackName), cancel }`. `status` is the text of the status line with the seconds. `download` resolves to true when the file was saved. Unmounting aborts the request. PdfMenu.tsx uses it and behaves as today, also when it closes.
3. New src/app/trace/print/handover.ts: how a job that lives only in this page reaches the print tab, inside the browser.
   - `openWithJob(job, jobs, view)`: opens `/?analysis=file&print=1` in a new tab (not `noopener`: the two tabs talk) and waits for its message `{ type: 'flow-tower:analysis-ready' }`. It answers only a message whose `source` is that tab and whose `origin` is `location.origin`, with `{ type: 'flow-tower:analysis-job', job, jobs, view }` sent to that same origin, once, then stops listening. It also stops after 60 seconds.
   - `receiveJob(): Promise<{ job, jobs, view }>` in the print tab: tells `window.opener` it is ready and takes the first `analysis-job` message from the opener, same origin. No opener, or no answer in 10 seconds, rejects with `This page opens from the PDF button of Analysis.`
   - `openWithJob` returns false when the browser blocked the new tab, else true. AnalysisPdf.tsx then shows `The browser blocked the new tab. Allow pop-ups for this page and try again.` in its status line.
   - The part that decides whether a message is accepted is a pure function, `isFrom(event, sender, origin, type)`.
   - Only the job is passed, never the texts of the file.
4. AnalysisPrint.tsx: `analysis=file` takes the job from `receiveJob` instead of the server, and draws the same `AnalysisPaper`.
5. New src/app/trace/AnalysisPdf.tsx, shown at the right end of the jump row of Analysis (pass it to `AnalysisPanel` as an optional prop): a button `PDF` whose title is `Download this Analysis as a PDF. No prompts, answers or tool results; file names, reports and objections can appear.` The same words must be readable without a mouse: use `aria-description`. A recorded job downloads through `usePdfDownload` from `/api/pdf?<analysisQuery>` with the settled range, the hidden roles and the search on screen. While it prints, the row shows the status and a Cancel button; after a failure it shows the message and a `Print view` button that opens `/?<analysisQuery>&print=1` in a new tab with `noopener`. A job opened from a file (`openedOf`), and any job when `STATIC` is true, goes to `openWithJob` with no request to the server. The button is not there when no run is in view. Changing the job on screen clears the message.
6. Tests: pdf-download.test.ts adapted, no case dropped; tests/analysis-handover.test.ts for `isFrom` (right sender, another sender, another origin, another type) and for `openWithJob` with a fake window, that the job is sent once and only to the tab it opened, and that a blocked tab gives false.

Files: src/app/hud/PdfMenu.tsx, src/app/hud/pdfDownload.ts, src/app/hud/usePdfDownload.ts+, src/app/trace/Analysis.tsx, src/app/trace/AnalysisPdf.tsx+, src/app/trace/charts.css (optional), src/app/trace/print/AnalysisPrint.tsx, src/app/trace/print/handover.ts+, tests/pdf-download.test.ts, tests/analysis-handover.test.ts+
