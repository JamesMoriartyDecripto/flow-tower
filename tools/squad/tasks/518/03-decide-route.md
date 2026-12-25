# 518-03: a server route that asks a decision model which action and target the user meant

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/server/voice.ts, src/server/plugin.ts (the `voiceHandler({` call only), src/core/types.ts (ResolvedTower, ResolvedLayer, ResolvedNode), tests/voice-chat-max-tokens.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-decide-route.test.ts and tests/voice-server.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the local parser knows fixed phrases only; the rest costs a 2 s agent turn. A decision model picks an action and a target with a probability in about 0.4 s.

1. New src/core/voice-intents.ts, pure (no DOM, no Node imports):
   - `INTENTS`, an object `as const`, exactly these keys and texts:
     go_to_layer: 'Move to one layer of the tower, by number, name or description'; go_to_node: 'Move to or open one node, by name (often misspelled) or description'; overview: 'Show the whole tower'; back: 'Go back one step'; map_view: 'Switch to the 2D map view'; tower_view: 'Switch to the 3D tower view'; library: 'Open the library of projects'; open_node_file: 'Open a file of the selected node'; close_file: 'Close the file that is open'; next: 'Go to the next item'; previous: 'Go to the previous item'; scroll_down: 'Scroll down in the open file'; scroll_up: 'Scroll up in the open file'; filter_types: 'Show only some types of node'; show_all_types: 'Show all node types again'; guided_tour: 'Start a spoken guided tour of the tower'; mic_off: 'Turn the microphone off'; ask_agent: 'A question, an explanation, a comparison, or a request with several parts: needs a written answer'; ignore: 'Noise, thanks, video subtitles, or speech not addressed to the app'.
   - `type Intent = keyof typeof INTENTS`; `MAX_TARGETS = 400`; `MAX_HEARD = 500`; `NO_TARGET = 'none'`.
   - `targetsOf(tower: ResolvedTower): Record<string, string>`: first `none: 'No layer or node is named or described'`; then `layer_<n>` (n from 1) → `Layer <n>: <title>` for every layer; then node.key → `Node "<label>" (<type>) in layer <n>. <first 70 characters of the description, or of the agent's name, or nothing>`.
   - `decisionQuestions(heard: string, targets: Record<string, string>)` returns `{ state: 'Heard: "<heard>"', questions: { action: { type: 'choice', instructions: SAY + ' Which action does the user want?', criteria: INTENTS }, target: { type: 'choice', instructions: SAY + ' Which layer or node does the user name or describe?', criteria: targets } } }`, where SAY is 'The state is what the microphone heard from a user of Flow Tower, an app that shows a system as a 3D tower of layers and nodes. Speech-to-text often garbles words. The user speaks Italian or English.'
   - `interface Decision { action: Intent; target: string; p: number }` and `readDecision(answers: unknown): Decision | undefined`. Each answer looks like `{ choice: string, probabilities?: Record<string, number>, confidence?: number }`; its probability is probabilities[choice], or else confidence. Undefined when an answer is missing, the action is not an INTENTS key, or a probability is not a finite number from 0 to 1. `p` is the lower of the two for go_to_layer and go_to_node, and the action's own for the others.
2. src/server/voice.ts:
   - VOICE_DEFAULTS gets `decision: 'google/gemini-decision-2'` and `threshold: 0.7`. VoiceConfig gets `decisionModel?: string` and `decisionThreshold?: number`.
   - The decision model is off when cfg.decisionModel is 'off'. The threshold is cfg.decisionThreshold when it is a finite number from 0 to 1, else the default.
   - GET / also answers `decision` (the model, or undefined when off) and `threshold`.
   - New route '/decide', limit 128_000, body { heard, targets }: 503 { error: 'the decision model is off' } when off; 400 when heard is not a non-empty string of at most MAX_HEARD characters, or targets is not a plain object with 1 to MAX_TARGETS entries that are all strings. Target texts are cut at 200 characters. It posts to '/decisions' with { model, ...decisionQuestions(heard, targets), and provider: { zdr: true } when cfg.zdr }. An upstream error goes through failed(). An unreadable decision answers 502 { error: 'the decision model sent no readable answer' }. Otherwise 200 { action, target, p, ms, cost, model }, cost from usage.cost.
   - Add the route to the doc comment list above voiceHandler.
3. src/server/plugin.ts: pass `decisionModel: env.FLOW_TOWER_DECISION_MODEL` and `decisionThreshold` (Number(env.FLOW_TOWER_DECISION_THRESHOLD) when that variable is set and not empty, else undefined).

New test file tests/voice-decide-route.test.ts (fake fetch, real http server on port 0, header 'x-flow-tower-voice': '1'):
- a good answer { answers: { action: { choice: 'go_to_node', probabilities: { go_to_node: 0.9 } }, target: { choice: 'a.b', probabilities: { 'a.b': 0.8 } } }, usage: { cost: 0.0002 } } gives action, target, p 0.8, cost 0.0002 and the model; the upstream url ends with /decisions and its body has provider { zdr: true } and both questions;
- action 'back' at 0.95 with target 'none' at 0.4 gives p 0.95;
- an unknown action gives 502; an upstream 500 gives 502;
- heard missing, heard of 501 characters, no targets, 401 targets, a non-string target: 400 and no upstream call;
- decisionModel 'off': 503 and GET / has no `decision`; default GET / has decision 'google/gemini-decision-2' and threshold 0.7; decisionThreshold 5 answers threshold 0.7;
- no key: 503; no header: 403;
- targetsOf on a small hand-made tower: the first key is 'none', then layer_1, then the node key.

Skills: tests

Files: src/core/voice-intents.ts+, src/server/voice.ts, src/server/plugin.ts, tests/voice-decide-route.test.ts+
