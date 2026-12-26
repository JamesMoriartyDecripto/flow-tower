# 525-05: a role run writes its own row

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append to it).
tools/squad/run.mjs is over 400 lines already and is meant to grow by this step: that is accepted, do not split it.
Read tools/squad/trace.mjs, tools/squad/run.mjs lines 1-25 (imports), 55-62 (issue), 285-335 (record, the exit handler, onInterrupt), the two lines that print a footer starting with `\n\n--- `, and tests/squad-terminal-events.test.ts (the mocked fetch and the env of a spawned run).
Verify: `run typecheck`, then `run test` on tests/squad-trace-run.test.ts and tests/squad-terminal-events.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the record of a run must hold what the model was given, every call it made with start and end, and how it ended. With tracing off, output, exit codes and files stay exactly as today.

1. tools/squad/run.mjs: just above `const record = `, open the recorder: `const trace = await openTrace(env, { project: projectOf(REPO), issue, step: env.SQUAD_STEP || null });` and `const runId` = `${role}-${Date.now()}-` plus 6 random hex characters (randomBytes of node:crypto). Just below the 'exit' handler, call `trace.startRun({ id: runId, role, model, node, commit, started })`, where commit is the HEAD sha of REPO, or null when git cannot tell.
2. In `record`, after appendRun: `trace.endRun(runId, { ended, outcome, mode: paidMode, cost, promptTokens, cachedTokens, outputTokens })` with cost null when costUnknown, then `trace.close()`. outputTokens is a new sum of `usage.completion_tokens`, added where promptTokens is added (the loop and `account`).
3. The two footers that start with `--- ` get ` · run ${runId}` just before ` · log `, only when `trace.on`.
4. New tests/squad-trace-run.test.ts, spawning run.mjs with a mocked fetch as tests/squad-terminal-events.test.ts does, with `"tracing": true` in config.json of a temp FLOW_TOWER_HOME and reading back with openStore(tracePath(env)): the footer names the run id, and that run has outcome finish, the cost and tokens the mock returned and the commit of the temp repo; an HTTP error leaves outcome http-error; a run stopped with SIGTERM leaves outcome interrupted; with tracing off no runs.db exists and the footer has no ' · run '; with runs.db a folder the run exits 0 and stderr has 'tracing off'.

Files: tools/squad/run.mjs, tests/squad-trace-run.test.ts+
