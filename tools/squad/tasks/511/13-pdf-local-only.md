# 511-13: a remote hub viewer gets the print view, not a server-side print

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; in tests/pdf-route.test.ts change existing tests only to add `remote: () => false`, and append the new test.
Read src/server/pdf.ts, src/server/plugin.ts (the `/api/pdf` mount, `hubOpts`, the `isRemote` import), src/server/auth.ts (`isRemote`), src/server/files.ts (`remoteReadAllowed`: why a remote viewer reads fewer files), tests/pdf-route.test.ts.
Verify: `run typecheck` and `run test` on tests/pdf-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511, lead's security review of step 11): on a hub, a remote viewer may read a referenced file only when its tower was shared by a satellite (`remoteReadAllowed`: under `<library>/towers/`). `GET /api/pdf` prints the document in the server's own browser, which reaches the server over loopback and so reads files as a local user. A remote viewer asking for `level=3` would get, in the files appendix of the PDF, the text of files the hub refuses to serve them directly. The print view in the viewer's own browser reads files through `/api/file` with the remote rules, so a remote viewer keeps a way to print.

1. src/server/pdf.ts: `PdfDeps` gains `remote: (req: IncomingMessage) => boolean`. Right after the cross-site check and before the method check, a request for which `remote(req)` is true gets `send(res, 403, { error: 'PDF printing is for this machine only', reason: 'remote viewer', fallback: 'print' })`. Nothing else changes.
2. src/server/plugin.ts: the `/api/pdf` mount passes `remote: (req) => isRemote(req, { hub: hubOpts.hub })`. Also delete the comment line right above that mount (`// The document as a PDF: …`): it narrates our own code. Delete the module comment at the top of src/server/pdf.ts too (the `/** GET /api/pdf?doc=… */` block before the imports) for the same reason; keep the doc comments on `PdfDeps.origin` and `pdfHandler`.
3. tests/pdf-route.test.ts: every existing `pdfHandler({ … })` call gets `remote: () => false`. Append `describe('pdf route: remote viewers (#511)')` with one test: a handler whose `remote` returns true answers 403 to `get('/?doc=dev-squad.tower.yaml&level=3')`, the JSON body has `fallback: 'print'`, and the fake printer recorded no url.

Files: src/server/pdf.ts, src/server/plugin.ts, tests/pdf-route.test.ts
