# 518-05: the page acts on a sure decision, and asks the agent for the rest

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/voice/voice.ts, src/core/voice-intents.ts, src/app/voice/commands.ts (VoiceAction, nodeTypeOf, norm), src/app/voice/journal.ts (Turn, record), tests/voice-tour-fallthrough.test.ts (how it drives useVoice.hear with a stubbed fetch).
Verify: `run typecheck` and `run test` on tests/voice-decide.test.ts, tests/voice-tour-fallthrough.test.ts, tests/voice-journal.test.ts and tests/voice-tour-stop.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): handle() in voice.ts sends to the agent every question-like phrase and everything the parser does not know. POST /api/voice/decide (step 03) names the action and target with a probability.

1. New src/app/voice/pick.ts: move PICK, FILLER and pickOf there from voice.ts, export pickOf, import it in voice.ts. No behaviour change; it keeps voice.ts near 400 lines.
2. New src/app/voice/decide.ts:
   - `IGNORE_MIN = 0.9`, `DECIDE_TIMEOUT_MS = 2500`.
   - `toAction(d: Decision, text: string, tower: ResolvedTower): VoiceAction | undefined`, pure. go_to_layer and go_to_node both follow the TARGET: 'layer_<n>' → { kind: 'layer', index: n - 1 } when that layer exists; a node key of the tower → { kind: 'node', tower: tower.id, key }; 'none' or unknown → undefined. overview, back, library → the same kind. map_view / tower_view → view. open_node_file → { kind: 'its-file', index: 0 }. close_file → 'close-file'. next / previous → { kind: 'step', dir: 1 / -1, what: 'auto' }. scroll_down / scroll_up → scroll. filter_types → { kind: 'types', only } with the node types named in the text (each word of norm(text) through nodeTypeOf, no duplicates), undefined when none is named. show_all_types → { kind: 'types' }. guided_tour → { kind: 'tour', op: 'start', said: text }. mic_off → 'mic-off'. ask_agent, ignore → undefined.
   - `interface Verdict { act?: VoiceAction; ignore?: boolean; log?: Turn['decision'] }`.
   - `async decide(text: string, tower: ResolvedTower, threshold: number, signal?: AbortSignal): Promise<Verdict>`: posts { heard: text cut at MAX_HEARD, targets: targetsOf(tower) } to /api/voice/decide with the x-flow-tower-voice header and the timeout (AbortSignal.any when available, as speak() in agent.ts does). More than MAX_TARGETS targets: returns {} without a request. Any failure (network, timeout, not ok, bad body): returns {}. Otherwise log is { model, action, target, p, ms, cost, threshold }; ignore is true when the action is 'ignore' and p >= Math.max(threshold, IGNORE_MIN); act is toAction(...) when p >= threshold.
3. src/app/voice/voice.ts:
   - start() reads `decision?: string; threshold?: number; model?: string` from GET /api/voice. VoiceState gets `decideAt?: number` (doc comment: the threshold, undefined when the server has no decision model), set to threshold only when decision is set. The chat model name (config.agent) and STT name (config.model) are kept in a module variable for the journal.
   - Split run(): a module function `act(text, action): string` holds what run() does after parseNow; run() calls it.
   - In handle(), after the parser branch and BEFORE stopTour(): when decideAt is defined, not picking, and a tower is on screen (the `tower` constant, so never in the library), set the caption { heard: text, did: 'Thinking…', options: undefined } and await decide(text, that tower, decideAt). If mine !== session afterwards, return. `ignore`: set did to 'Not for me, I think: say it again if it was', record({ ...context, route: 'decision', did: 'ignored', outcome: 'done', decision: log }) and return, without armIdle and without stopping a tour. `act`: const did = act(text, action); when did is not NOT_UNDERSTOOD, record({ ...context, route: 'decision', did, outcome: 'done', decision: log }), armIdle() and return. Otherwise go on to the agent as today.
   - Every agent record() call after that (done, error, interrupted) also carries `decision: log` when there is one and `model` (the chat model). `context` carries `sttModel` when the transcript came from transcribe() (stt.sttMs is defined).
   - With decideAt undefined nothing changes.

New test file tests/voice-decide.test.ts:
- toAction: one case per mapping above, including go_to_node with target 'layer_2' → layer index 1, target 'none' → undefined, 'layer_99' → undefined, filter_types with "voglio vedere solo gli strumenti" → only ['tool'], and with "voglio vedere solo quelli" → undefined;
- decide(): p 0.8 at threshold 0.7 acts; p 0.6 does not and still returns log; ignore at 0.85 is not ignored, at 0.95 is; a 500, a rejected fetch and a body without p give {};
- useVoice.hear with agent true and decideAt 0.7 on an example tower: "portami dove si uniscono le modifiche" with a decision for one node selects that node with no /api/voice/chat call; with p 0.3 it calls /api/voice/chat; "livello 2" makes no /decide call; with decideAt undefined no /decide call is made.

Skills: tests

Files: src/app/voice/pick.ts+, src/app/voice/decide.ts+, src/app/voice/voice.ts, tests/voice-decide.test.ts+
