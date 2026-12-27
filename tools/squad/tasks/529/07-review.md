# 529 07: three faults found reading the voice tools

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change.
Read src/app/voice/trace-report.ts lines 28-45 and 170-231, src/app/voice/trace-act-tools.ts lines 140-185, src/app/voice/actions.ts lines 28-55 and 130-150, src/app/voice/tools.ts lines 118-125 and 380-392, tests/voice-trace-report.test.ts, tests/voice-trace-tools.test.ts, tests/voice-trace-commands.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): with more than 12 phases the figures of a job lose the agents and the models; a role that does not exist hides every lane; and "open the timeline" said from the library leaves the library on screen.

1. trace-report.ts: `figures` answers `{ topic, groups }`, each group `{ of, rows, more }` with its own limit of 20 rows. time: `phases`, then `pause`. cost: `phases`, `roles`, `models`, each with the most costly first. reviews: `rounds`, `outcomes`. files: `files`. tools: `tools`, `roles`, `checks`. problems: `events`, `remarks`. Rows keep label and value.
2. trace-act-tools.ts, onlyRoles: a name that matches no role is an error that lists the roles of the job, and nothing changes on screen; the same when no role is given.
3. Going to Trace or Analysis closes the library: in tools.ts for navigate to trace or analysis, and in actions.ts for the kind `space`, call `showLibrary(false)` first when the library is open. `space: tower` from the library closes it too.
4. Tests: a job of 25 phases still gives every role and model for cost, ordered by cost, and `more: 5` for phases; an unknown role changes nothing and lists the roles; navigate and the spoken phrase close an open library. Adapt the present tests of figures to the groups.

Files: src/app/voice/trace-report.ts, src/app/voice/trace-act-tools.ts, src/app/voice/actions.ts, src/app/voice/tools.ts, tests/voice-trace-report.test.ts, tests/voice-trace-tools.test.ts, tests/voice-trace-commands.test.ts (optional), tests/voice-trace-agent.test.ts (optional), src/app/voice/trace-tools.ts (optional)
