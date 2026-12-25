# 518f-01: one narration for the whole tower, in general

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never empty an existing test file, change only what this task changes on purpose.
Read src/app/voice/narrate.ts (ask, narrateLayer, NARRATE_TOOL, capSpoken, firstSentence), src/server/voice.ts (CHAT_MAX_TOKENS_LIMIT), tests/voice-narrate-retry.test.ts, tests/voice-chat-max-tokens.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-narrate-tower.test.ts, every tests/voice-narrate*.test.ts and tests/voice-chat-max-tokens.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): "explain this tower" walks every node. In general, people want what the system does and one sentence per layer. The prompt below was measured on two real towers (9 and 14 layers, 2 to 3 s, every layer covered): use the exact text.

1. narrate.ts: turn the private `ask` and the retry loop of narrateLayer into one exported generic helper that takes the messages, the tool, max_tokens and a reader `(args: unknown) => T | undefined`, keeping behaviour (status rules, one retry after RETRY_WAIT_MS, cost sum, abort). narrateLayer uses it. Export capSpoken and firstSentence.
2. src/server/voice.ts: CHAT_MAX_TOKENS_LIMIT becomes 2400 (14 layers took 953 tokens). Adapt the assertion on the old limit.
3. New src/app/voice/narrate-tower.ts:
   - `interface TowerNarration { intro: string; layers: string[] }`, layers has one entry per layer of the tower, in order.
   - `narrateTower(tower, { said, language }, signal)` → TowerNarration & { cost, fallback }. One request, max_tokens 2400, tool narrate_tower { intro: string, layers: [{ layer: integer, sentence: string }] } (all required, additionalProperties false; descriptions: 'One or two short sentences on what the whole system does.', 'One line per layer, in the order given.', 'The layer number, as given.', 'One spoken sentence, at most 25 words, on what the layer is for.').
   - System message: `You explain a whole Flow Tower aloud, in general. Call narrate_tower once. Write in the language named by the Language line, whatever the language of the brief. Plain spoken text, no markdown, lists or code. Use only the brief: never guess, never add a fact that is not in it. intro: one or two short sentences on what the whole system does and for whom, not how many layers it has. layers: exactly one line per layer, in the order given, with its number and one spoken sentence of at most 25 words on what that layer is for and how it follows from the one before. Tell one story from the first layer to the last. Do not list or name single nodes, commands or files. Do not say the layer's number or read its title aloud as a heading.`
   - User message lines: `Request: <said>`, `Language: Italian|English`, `Tower: <json>` with { name, description (cut to 600), layers: [{ layer: number from 1, title, description (cut to 300), nodes: labels }] }.
   - Reading: trim and capSpoken every text; a layer number outside the tower or repeated is ignored; a layer without a sentence gets its own text (`title. first sentence of its description`, or the title). No intro and no valid layer = unusable, so it is retried. After two failures everything is the tower's own text: intro = name and first sentence of the description, fallback true.

New test file tests/voice-narrate-tower.test.ts (stubbed fetch, examples/dev-squad): the request (tool name, language line, one brief entry per layer, max_tokens); a good answer; an answer missing one layer and with one unknown number; two failures give the fallback with one entry per layer; an abort throws.

Skills: tests

Files: src/app/voice/narrate-tower.ts+, src/app/voice/narrate.ts, src/server/voice.ts, tests/voice-narrate-tower.test.ts+, tests/voice-chat-max-tokens.test.ts (optional), tests/voice-narrate-limits.test.ts (optional), tests/voice-narrate-retry.test.ts (optional)
