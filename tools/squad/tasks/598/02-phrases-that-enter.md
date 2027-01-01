# 598 02: the phrases that enter a sub-tower

Rules: English only; edit only the files named below; plain functions; no comment but the kinds the style rules keep; append to existing tests, never empty them.
Read src/app/voice/commands.ts whole, src/app/voice/route.ts, src/app/voice/agent.ts (`wantsAgent`), tests/voice-enter.test.ts.
Reuse: `norm`, `phrase`, `best`, `nodeCandidates`, `STOP`, `VERBS`, `isFixed`, all in commands.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#598): the parser takes only whole phrases such as "entra" (src/app/voice/commands.ts:250). "entra nella sottotorre di questo nodo" is not understood, and "entra nel nodo ebook" selects the node and stays outside.

1. src/app/voice/commands.ts: one function reads a normalized text as a wish to enter, and says if it is about the selected node or gives the words of a name. It runs where the `enter` regex is today, and replaces it.
   - Verbs: entra, entriamo, entrare, enter, go into, go inside, dive in, dive into; for a phrase that says sub-tower also apri, open, vai, go to. Polite openings that `STOP` lists ("puoi", "can you", "per favore") may come first.
   - Sub-tower: sottotorre, sotto torre, sub torre, subtorre, sub tower, subtower, with or without an article or "nella", "in", "into", "the", "its", "sua".
   - Selected node: every phrase that works today; "entra nella sottotorre", "entra nella sottotorre di questo nodo", "entra nella sua sottotorre", "entra in questo nodo", "apri la sottotorre di questo nodo", "enter the sub-tower", "enter this node", "enter the sub-tower of this node", "open its sub-tower".
   - Named node: "entra nella sottotorre del nodo X", "entra nella sub tower di X", "apri la sottotorre di X", "entra nel nodo X", "enter the sub-tower of X", "enter the sub-tower of the X node", "enter the X sub-tower", "enter the X node", "go into the X node".
   - Only the words of the command are taken away: in "entra nel nodo sub tower builder" the name is "sub tower builder".
   - The name is matched with `best` over the nodes of the tower on screen. In a tie, the nodes with a sub-tower are kept when there is one; one left means enter it, several are a numbered choice whose options enter. This is decided before the cut to four options. No match: `unknown`.
   - "entra in X" with no "nodo", "node" or sub-tower word: what the parser answers today, but when that is a node it is entered, and when it is a choice its nodes are entered. Layers and projects stay as they are: "entra nel progetto dev squad" opens the project, "entra nel secondo livello" focuses the layer.
2. `isFixed`: an `enter` with no node is a fixed phrase, as today; an `enter` with a node is not, because its name is matched loosely.
3. tests/voice-enter.test.ts, appended, on `examples/dev-squad` and `examples/ebook-studio`: every phrase above, in both languages, with the coder node of dev-squad and the writer node of ebook-studio; "vai al nodo coder" and "coder" alone still select; a misheard name; a tie between two nodes that have a sub-tower, and a tie where one has it; a tower with nodes named "Entry point", "Enter the queue" and "Sub-tower builder", each reached by "vai al nodo …" and entered by "entra nel nodo …"; questions such as "come entro nella sottotorre?" are not an enter; `isFixed` for both forms.

Files: src/app/voice/commands.ts, tests/voice-enter.test.ts
