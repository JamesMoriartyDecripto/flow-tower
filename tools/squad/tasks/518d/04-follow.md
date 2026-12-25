# 518d-04: when the agent explains a layer or the tower, the screen follows its words

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines (voice.ts is already over: add as little as possible there); never empty an existing test file, change only the assertions this task changes on purpose.
Read src/app/voice/agent.ts (PROMPT, TurnEvents, converse, say), src/app/voice/voice.ts (the `sentence` callback in handle), src/app/voice/tour.ts (how a node is selected), tests/voice-answer.test.ts (fake chat stream).
Verify: `run typecheck` and `run test` on tests/voice-follow.test.ts, tests/voice-agent.test.ts and tests/voice-answer.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): an explanation the tour did not take goes to the agent, which talks about nodes while the screen stays still.

1. New src/app/voice/follow.ts:
   - `mentioned(sentence, tower, focusedLayer?)`: the first node label or layer title written in the sentence exactly (case-sensitive, not inside a longer word; Unicode letters count as word characters), as `{ node: key }` or `{ layer: index }`, else undefined. At the same position the longer name wins. A label that several nodes share: the one in focusedLayer, else none. A layer title is used only when the sentence names no node.
   - `followSentence(sentence, tools)`: does nothing unless tools includes 'list_layers' or 'layer_nodes', and nothing when it includes 'select_node'. Otherwise a mentioned node of the tower on screen is selected and its layer focused; a mentioned layer is focused with the selection cleared.
2. agent.ts: TurnEvents.sentence gets a second argument, the names of the tools used so far in the turn. voice.ts: `say(s, () => followSentence(s, tools))`, so the screen moves when the sentence plays.
3. PROMPT, small edits:
   - the "- Files:" line starts with: 'Files: node_files lists the files and the links of a node and opens its Files tab. Links are web pages: name them by label, say they open with a click in that tab, and never claim to have read them.' and keeps the rest from 'open_file shows one' on;
   - add: '- When you explain a layer or several nodes, give each node its own short sentence with its exact name: the screen selects it as you say it.'
   - add: '- Never use a gendered form for yourself (in Italian not "sono sicura" or "sono sicuro": say "confermo").'

New test file tests/voice-follow.test.ts: mentioned() cases (exact, lower case is no match, inside a longer word is no match, longest wins, shared label, layer title only without a node); followSentence with layer_nodes selects and focuses, with node_info alone or with select_node does nothing.

Skills: tests

Files: src/app/voice/follow.ts+, src/app/voice/agent.ts, src/app/voice/voice.ts, tests/voice-follow.test.ts+, tests/voice-agent.test.ts (optional), tests/voice-answer.test.ts (optional)
