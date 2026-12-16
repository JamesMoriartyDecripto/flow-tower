# 511-16: review of part B: a download every browser keeps, own keys only, one comment

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append only).
Read src/app/hud/PdfMenu.tsx (the `download` function), src/server/pdf.ts (the `known` line), src/cli/printDoc.ts (`loadChromium`), tests/pdf-route.test.ts.
Verify: `run typecheck` and `run test` on tests/pdf-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. Do not run the e2e suite: the lead runs it.

Why (#511, review of part B):
- The download clicks an anchor that is not in the document and revokes the blob URL in the same tick. Chrome copes. Firefox and Safari can drop a download whose URL is revoked before they read it.
- `ws?.towers[doc]` is a plain property read, so `doc=__proto__` or `doc=constructor` finds an inherited member and passes as a known tower.
- The doc comment on the private `loadChromium` explains our own code.

1. src/app/hud/PdfMenu.tsx, in `download`, on a 200 answer: set `a.style.display = 'none'`, `document.body.append(a)` before `a.click()`, `a.remove()` right after it, and revoke the URL later with `setTimeout(() => URL.revokeObjectURL(url), 40_000)` instead of right away. Keep `close()` and `return` as they are.
2. src/server/pdf.ts: in the `known` line, `!!ws?.towers[doc]` becomes `!!ws && Object.hasOwn(ws.towers, doc)`.
3. src/cli/printDoc.ts: delete the doc comment line above `async function loadChromium()`.
4. tests/pdf-route.test.ts: append one test to `describe('pdf route: refusals (#511)')`'s file (a new `describe('pdf route: own keys only (#511)')` is fine): `get('/?doc=__proto__&level=2')` and `get('/?doc=constructor&level=2')` both answer 404, and the fake printer recorded no url.

Files: src/app/hud/PdfMenu.tsx, src/server/pdf.ts, src/cli/printDoc.ts, tests/pdf-route.test.ts
