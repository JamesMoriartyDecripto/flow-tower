# 518-01: the chat route sends a reasoning effort and a tool_choice the model accepts

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/server/voice.ts, src/server/plugin.ts (the `voiceHandler({` call only), tests/voice-chat-max-tokens.test.ts (how a fake upstream is built).
Verify: `run typecheck` and `run test` on tests/voice-chat-effort.test.ts, tests/voice-server.test.ts and tests/voice-chat-max-tokens.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): /api/voice/chat sends no reasoning effort, so each model runs at its own default, often a slow one. `tool_choice: 'none'` is refused by meta/muse-ember-1.1. The new default model needs both fixed.

1. src/server/voice.ts:
   - `VOICE_DEFAULTS.chat` becomes `'meta/muse-ember-1.1'`; add `effort: 'minimal'` to VOICE_DEFAULTS. Update the doc comment above it: picked on 2026-12-25 (examples/voice-commands/options/llm-intent.md); drop the sentence about the benchmark of six.
   - `VoiceConfig` gets `chatEffort?: string`.
   - Export `EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const`. In voiceHandler: the effort is `cfg.chatEffort` when it is one of EFFORTS; otherwise `VOICE_DEFAULTS.effort` only when chatModel is `VOICE_DEFAULTS.chat`; otherwise undefined (another model keeps its own default).
   - Both chat completions (the '/chat' route and the `complete` function given to learningRoutes) send `reasoning: { effort }` when the effort is defined, and no `reasoning` key otherwise. In `complete`, keep `...body` able to override it.
   - '/chat': with `answer === true`, tool_choice is `'none'`, except for a model that starts with `meta/`, which gets `'auto'` (its endpoint refuses 'none'; the page ignores a tool call on the last step). Otherwise 'auto' as now.
   - GET / also answers `effort`.
2. src/server/plugin.ts: pass `chatEffort: env.FLOW_TOWER_AGENT_EFFORT` in the voiceHandler call.

New test file tests/voice-chat-effort.test.ts (fake fetch, a real http server on port 0, as in tests/voice-chat-max-tokens.test.ts):
- default config: upstream body has model 'meta/muse-ember-1.1' and reasoning { effort: 'minimal' };
- chatModel 'google/gemini-3.5-flash-lite' with no effort: no `reasoning` key;
- the same with chatEffort 'low': reasoning { effort: 'low' }; with chatEffort 'turbo': no `reasoning` key;
- answer: true: tool_choice 'none' for 'google/gemini-3.5-flash-lite', 'auto' for the default model;
- GET / answers effort 'minimal' on the default config.

Skills: tests

Files: src/server/voice.ts, src/server/plugin.ts, tests/voice-chat-effort.test.ts+
