# 598 08: "fammi vedere la sottotorre" enters it

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts (`LEAD`, `STOP`, `enterRest`), tests/voice-enter.test.ts.
Reuse: `enterRest` and its rule for "mostrami", "show me".
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598, tried on step 07): "fammi vedere la sottotorre di ebook" selects the node and "fammi vedere la sottotorre di questo nodo" is unknown, while "mostrami la sottotorre di ebook" enters. The words "fammi vedere" are dropped as an opening before the verb is read.

1. src/app/voice/commands.ts: "fammi vedere", "vediamo" and "let me see" are read as "mostrami": they enter only when the phrase says sub-tower.
2. tests/voice-enter.test.ts, appended: the three openings with a named node and with "questo nodo" / "this node"; "fammi vedere il nodo ebook" still selects, "fammi vedere il primo livello" still focuses the layer.

Files: src/app/voice/commands.ts, tests/voice-enter.test.ts
