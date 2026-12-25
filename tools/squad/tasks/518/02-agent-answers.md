# 518-02: an agent turn always answers: 6 steps, an answer-now message, never a silent "…"

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/voice/agent.ts (lines 1-190), tests/voice-tools.test.ts (how it loads a tower into the store), tests/voice-agent.test.ts (lines 1-60, how fetch is stubbed).
Verify: `run typecheck` and `run test` on tests/voice-answer.test.ts and tests/voice-agent.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): `MAX_STEPS = 4` in converse() ends turns that still want a tool, then `reply ||= '…';` shows and journals "…" as a done answer (12 of 66 benchmark turns).

1. src/app/voice/agent.ts:
   - `MAX_STEPS` becomes 6.
   - On the last step only, the messages posted are `[...messages, { role: 'system', content: ANSWER_NOW }]`; that message is not kept in `messages`. `const ANSWER_NOW = 'This is your last step: no more tool calls. Answer the user now, in their language, with what you already know; if you did not find it, say so.';`
   - On the last step, tool calls the model still returns are ignored: they are not run and not pushed; the content of that step is the reply.
   - Replace `reply ||= '…';`: when reply is empty, throw `new Error('the model gave no answer, try asking in another way')` before the history is touched. voice.ts already shows it as "No answer: …" and journals it as an error.

New test file tests/voice-answer.test.ts, with fetch stubbed to answer /api/voice/chat with server-sent events (`data: {json}\n\n` lines, then `data: [DONE]\n\n`). Call forget() before each case:
- a model that asks for `list_layers` on steps 1 to 5 and answers "Ecco." on step 6: converse resolves with reply 'Ecco.', six posts, only the sixth has `answer: true` and ends with the ANSWER_NOW system message, and no earlier post contains it;
- a sixth step with both content "Ecco." and a tool call: reply 'Ecco.', and the tool list has 5 entries;
- a model that always calls a tool and never writes: converse rejects with /no answer/, after six posts;
- after that rejection, a following turn's messages do not contain the failed question.

Skills: tests

Files: src/app/voice/agent.ts, tests/voice-answer.test.ts+
