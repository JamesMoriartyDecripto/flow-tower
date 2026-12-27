# 525-audit 08: files and rows

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/core/{trace,trace-file,trace-run}.ts, src/server/{trace-db,traces,plugin}.ts, src/app/trace/{RawText,EventDetails}.tsx, tests/trace-{file,run,db}.test.ts, tests/traces-route.test.ts.
Verify: `run typecheck`, `run test` on those four test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved these on real inputs.

1. trace-file.ts: a file saved without prompts still carries the output of the project check, up to 40,000 characters of log. shortEvent drops `text` for every event; a run's report stays. EventDetails shows an event's `text` with RawText when there is one, so a failed check can be read. The count limits hold before the events are validated: the arrays of phases, events, steps, findings and inputs have a max in the schema, checked before their items (`z.array(z.unknown()).max(n).pipe(z.array(item))`), and too many gives the "large" message.
2. trace-db.ts: when the body of a text has expired, keep the reference with its hash and leave `size` out (optional in TraceText and in the file schema), so the viewer says that the text is gone. RawText leaves the size out of its label then. A row whose data is not valid JSON is read as null data, not as an error of the whole job.
3. trace-run.ts: a missing or unknown severity is "high", as in gate.mjs, never "low". A run with no outcome and no end has `outcome` "no end recorded" and failed true when its last event is older than one hour; a younger one is still running and not failed. runEvent gets the current time as a parameter.
4. traces.ts: the URL is parsed inside the try, so `GET /api/traces//` answers 400 or 500 and the server goes on. plugin.ts: the remote check of /api/traces uses `{ hub: true }` always, so a request that came through a proxy is refused in every mode. Tests for each point.

Files: src/core/trace.ts, src/core/trace-file.ts, src/core/trace-run.ts, src/core/trace-job.ts (optional), src/server/trace-db.ts, src/server/traces.ts, src/server/plugin.ts, src/app/trace/RawText.tsx, src/app/trace/EventDetails.tsx, tests/trace-file.test.ts (optional), tests/trace-run.test.ts (optional), tests/trace-db.test.ts (optional), tests/traces-route.test.ts (optional), tests/trace-job.test.ts (optional), src/app/trace/RawEvent.tsx (optional)
