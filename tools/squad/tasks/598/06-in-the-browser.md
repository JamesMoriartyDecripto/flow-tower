# 598 06: entering by voice, in the browser

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read e2e/voice.spec.ts lines 1-50 and the test of #128, e2e/fixtures.ts.
Reuse: `openProject`, `state`, `ws`, `__flowTower.hear`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line. The lead runs the browser test.
Skills: tests

Why (#598): the whole way, from the words to the tower on screen and the caption.

1. e2e/voice.spec.ts, one test appended, on ebook-studio, with the voice routes answered as the other tests do and no network: "entra nella sottotorre di questo nodo" with nothing selected shows the caption that asks for a node; "entra nella sottotorre del nodo writer" opens the tower of the writer and the breadcrumb shows it; "indietro" comes back to ebook-studio; "vai al nodo writer" selects it and stays; "entra nella sottotorre di questo nodo" enters, with the agent on; no call reaches the decision model or the agent.

Files: e2e/voice.spec.ts
