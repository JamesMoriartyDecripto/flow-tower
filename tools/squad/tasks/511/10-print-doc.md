# 511-10: one print function for the document, shared by the CLI and the server

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/cli/export.ts, src/core/doc-check.ts (`DomFacts`, `WorkspaceFacts`, `checkDocument`, `failedChecks`), src/core/doc.ts (`towerDoc`), src/core/docLibrary.ts, src/core/docFiles.ts (`fileKey`), tests/doc-check.test.ts (how facts are built).
Verify: `run typecheck` and `run test` on tests/print-doc.test.ts and tests/doc-check.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511): the next step adds `GET /api/pdf`, a download that prints the same document the CLI prints. Today the printing, the page facts and the checks live inside `run` in src/cli/export.ts, next to the throwaway server and the file writing. The server must reuse them, not copy them.

1. New src/cli/printDoc.ts. Move from src/cli/export.ts, unchanged in behaviour: `PAGE_FACTS`, `pageCount`, and `workspaceFacts` renamed `workspaceFactsOf(workspace: Workspace, towerId: string, level: 1 | 2 | 3 | 4): WorkspaceFacts`, which takes a loaded workspace instead of a path (export.ts loads it with `loadLibrary` and passes it). Add `export async function printDocument(page: DocPage, url: string, facts: WorkspaceFacts, timeoutMs: number): Promise<{ bytes: Buffer; results: CheckResult[]; failed: CheckResult[] }>`, with `DocPage` the slice of Playwright's `Page` it uses (`goto`, `waitForSelector`, `evaluate`, `emulateMedia`, `pdf`). It does what `run` does between `page.goto` and `failedChecks`: goto the url, wait for `html[data-doc-ready="1"], html[data-doc-error]` (timeoutMs), read `PAGE_FACTS`, emulate print media, `page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true })` into memory (no path), then `checkDocument(dom, { ...facts, pdfPages: pageCount(bytes) })` and `failedChecks`. Use the result type `checkDocument` already returns for `CheckResult` (import it, or export it from doc-check.ts if it is not exported).
   Fix one thing while moving `PAGE_FACTS`: it reads the rows of every `main .control` table, so on a level-4 library the last project's table overwrites the library totals and `export --level 4` is refused (`control counts match the workspace: layers: page 3, workspace 9`). Read the rows of the first table only: `document.querySelector('main .control')`, then its `tr` rows (no rows when it is missing).
2. src/cli/export.ts uses `printDocument` and `workspaceFactsOf`: it still writes the bytes to its temp file and then to `out` only when `failed` is empty, and prints the same lines as today. The `signal.aborted` check stays right after the print.

3. src/cli/browser.ts: delete the first line, the module comment `/** The one browser launcher of the CLI's printed documents. */`, and the blank line after it (review of part A: a module header is not one of the comment kinds the style rules keep). Change nothing else in that file.

New test file tests/print-doc.test.ts:
- `pageCount` of a buffer holding `/Type /Page` three times and `/Type /Pages` once is 3.
- `workspaceFactsOf` on examples/dev-squad (loaded with `loadLibrary`) at level 2: `towerId` is the root id, `towers` starts with it and has no duplicate, `files` is empty; at level 3 `files` is not empty; at level 4 `towerId` is `library`.
- `printDocument` with a fake page: `evaluate` returns facts that match (build them from `workspaceFactsOf` as tests/doc-check.test.ts builds a passing `DomFacts`), `pdf` returns a buffer with one `/Type /Page`: the result's `failed` is empty and `bytes` is that buffer; the fake recorded `emulateMedia({ media: 'print' })` before `pdf`. With a fake whose facts have `docError: 'boom'`, `failed` is not empty.

Skills: tests

Files: src/cli/printDoc.ts+, src/cli/export.ts, src/cli/browser.ts, src/core/doc-check.ts (optional), tests/print-doc.test.ts+
