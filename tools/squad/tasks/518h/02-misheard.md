# 518h-02: words the transcription gets wrong are still understood

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never empty an existing test file, append new cases.
Read src/core/voice-intents.ts, src/app/voice/agent.ts (PROMPT), src/app/voice/decide.ts (toAction), src/app/voice/commands.ts (its-file), src/app/voice/actions.ts, src/app/voice/referents.ts (runItsFile), src/app/voice/mic.ts (MAX_SPEECH_MS), tests/voice-decide.test.ts, tests/voice-referents.test.ts, tests/voice-intents-quote.test.ts.
Verify: `run typecheck` and `run test` on tests/voice-misheard.test.ts, tests/voice-decide.test.ts, tests/voice-referents.test.ts, tests/voice-commands.test.ts, tests/voice-intents-quote.test.ts and tests/voice-agent.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): in real use "nodo" came back from speech-to-text as "video", "mondo" and "questionare", and the app answered that there is no video. Measured with the sentence below, "Spiegami questo nuovo video." goes from ignore 0.81 to ask_agent 0.95, and real subtitle noise is still ignored at 0.94 or more.

1. voice-intents.ts: export `MISHEARD` with exactly this text: `The word "nodo" is often misheard as "video", "mondo", "modo", "ruolo" or "nuovo", and "questo nodo" as "questionare": read those as the node when that makes sense.` In SAY, put it right after `Speech-to-text often garbles words.`
2. agent.ts PROMPT: after the line that starts with `- "this node" / "questo nodo"`, add the line: `- The user's words come from speech-to-text, which garbles them. ${MISHEARD} A name that matches nothing is usually a node's name misheard: search the closest one, and never discuss the wrong word with the user.`
3. "Triage ha dei file collegati" with nothing selected answered "No node selected", although the decision named the node. The action `its-file` gets an optional `node?: string` (a node key). toAction sets it for open_node_file when the target is a node of the tower on screen (targetAction gives a 'node'), and leaves it out otherwise. actions.ts passes it on, and runItsFile(index, node?) selects that node and focuses its layer first (as the 'node' action does in actions.ts), then goes on as today. targetAction itself is not changed.
4. mic.ts: MAX_SPEECH_MS from 8000 to 20_000: a real 8 s sentence was cut in the middle. Update the "8 s clips" comment to 20 s.

New tests/voice-misheard.test.ts: the instructions of both decision questions and the agent's system message contain MISHEARD; toAction for open_node_file with a node target carries its key, with 'none' or a layer target it does not; runItsFile with a node selects it, focuses its layer and opens its file or Files tab.

Skills: tests

Files: src/core/voice-intents.ts, src/app/voice/agent.ts, src/app/voice/decide.ts, src/app/voice/commands.ts, src/app/voice/actions.ts, src/app/voice/referents.ts, src/app/voice/mic.ts, tests/voice-misheard.test.ts+, tests/voice-decide.test.ts (optional), tests/voice-referents.test.ts (optional)
