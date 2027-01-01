# 598 03: "e-book" names the node "Ebook"

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts (`norm`, `STOP`, `score`), tests/voice-commands.test.ts.
Reuse: `norm`, which both the words heard and the names of the nodes go through.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598, tried on main): with a node "Ebook", "vai al nodo e-book" offers four other nodes with "book" in their name. `norm` turns "e-book" into "e book", and "e" is a word that is dropped.

1. src/app/voice/commands.ts, `norm`: a single letter followed by a hyphen and a word is joined to it: "e-book" gives "ebook", "E-mail" gives "email", "x-ray" gives "xray". Longer hyphenated words stay split as today ("sub-tower" gives "sub tower").
2. tests/voice-enter.test.ts, appended: `norm` on those words; node "Ebook" reached by "vai al nodo e-book" and node "E-book" reached by "vai al nodo ebook"; "entra nella sottotorre del nodo e-book" enters it.

Files: src/app/voice/commands.ts, tests/voice-enter.test.ts
