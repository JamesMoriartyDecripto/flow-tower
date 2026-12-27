# 529 09: guards found by the reviews

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines (voice.ts and tools.ts as they are). Every new test must fail without the change.
Read src/app/voice/toolset.ts, src/app/voice/agent.ts lines 95-140, src/app/voice/voice.ts lines 325-380 and where it calls parseCommand, src/app/voice/actions.ts lines 52-70 and 130-160, src/app/voice/trace-act-tools.ts lines 60-82, 112-130 and 195-225, src/app/voice/trace-tools.ts lines 60-84, src/core/voice-trace-intents.ts lines 24-45, src/core/redact.ts (exports only), tests/voice-trace-agent.test.ts, tests/voice-trace-decide.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the voice-trace test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): the reviews and a trial in the browser found places where the tower and the job get mixed.

1. toolset.ts, runAny: a name that is not in toolsNow() at that moment is not run; it answers JSON `{ error }` that names it and says it is not available on this screen.
2. agent.ts: TRACE_PROMPT goes among the other system messages, before the user's text, and is still chosen at each step from the space on screen: a small function builds the list for a step. Remove the inline comment about it.
3. voice.ts: the decision model is asked about the job only when workspace() is not `tower` and a job is open; about the tower only when workspace() is `tower`; in Trace with no job it is not asked, and the text goes to the agent.
4. actions.ts, execute: an action of the tower (every kind but `space`, `trace`, `library`, `hub`, `mic-off`, `close-file`, `scroll`, `ambiguous` and `unknown`) leaves Trace or Analysis first with goTo('tower'). Today "show me the security node", said in the library over Trace, selects the node behind the job.
5. trace-act-tools.ts: the text of traceText passes through redact() before it is cut, since an opened file can come from someone else. phaseOf uses bestMatch for names, with one threshold.
6. trace-tools.ts: trace_find with no words is an error.
7. voice-trace-intents.ts: the roles come before the phases, so the limit never drops a role.
8. Tests for each point: a tower tool called in Trace is refused and trace_text in the tower too; the prompt stands before the user's message; no decision request in Trace without a job; a tower action from the library over Trace ends in the tower space; a key-shaped text in an opened file comes out redacted (build the sample from two parts, as tests/trace-redact.test.ts does); trace_find with no words; 450 phases still name every role.

Files: src/app/voice/toolset.ts, src/app/voice/agent.ts, src/app/voice/voice.ts, src/app/voice/actions.ts, src/app/voice/trace-act-tools.ts, src/app/voice/trace-tools.ts, src/core/voice-trace-intents.ts, tests/voice-trace-agent.test.ts, tests/voice-trace-decide.test.ts, tests/voice-trace-tools.test.ts, tests/voice-trace-intents.test.ts (optional), tests/voice-trace-commands.test.ts (optional), tests/voice-agent.test.ts (optional)
