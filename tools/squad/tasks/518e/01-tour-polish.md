# 518e-01: the caption stays off the node panel, and the tour says node names as written

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never empty an existing test file.
Read src/app/styles.css (.voice-caption at about line 534, .inspector at 110), src/app/voice/narrate.ts (NARRATOR, NARRATE_TOOL), tests/voice-narrate.test.ts (how the request messages are read).
Verify: `run typecheck` and `run test` on tests/voice-narrate-names.test.ts and tests/voice-narrate.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the tour now opens the panel of each node, and the voice caption (centred on the page, up to 640px wide) covers that panel's title at 1440px. The narrator also translated a node's label (an English label became an Italian phrase), so the voice and the screen did not match.

1. styles.css, right after the .voice-caption rules: inside `@media (min-width: 1100px)`, `body:has(.inspector) .voice-caption` gets `left: 268px; right: 448px; width: fit-content; margin-inline: auto; transform: none;` so it is centred in the free space between the layer list and the inspector.
2. narrate.ts: in NARRATOR replace `never only the node's name or label, in the order given.` with `never only the node's name or label, in the order given. Each line names its node by its label, copied exactly as written in the brief and never translated.` In NARRATE_TOOL the sentence description becomes 'One full spoken sentence, at most 20 words, on what the node does or holds. It contains the node label exactly as given, never translated.'

New test file tests/voice-narrate-names.test.ts: the system message of a narrateLayer request (stubbed fetch, as in tests/voice-tour-language.test.ts) contains 'copied exactly as written in the brief and never translated'; NARRATE_TOOL's sentence description contains 'never translated'.

Skills: tests

Files: src/app/styles.css, src/app/voice/narrate.ts, tests/voice-narrate-names.test.ts+
