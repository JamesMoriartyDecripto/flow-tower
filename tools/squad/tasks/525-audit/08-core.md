# 525-audit 08: files and rows

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/core/{trace,trace-file,trace-run}.ts, src/server/{trace-db,traces,plugin}.ts, src/app/trace/{RawText,EventDetails}.tsx, tests/trace-{file,run,db}.test.ts, tests/traces-route.test.ts.
Verify: `run typecheck`, `run test` on those four test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved these on real inputs.

1. trace-file.ts: a file saved without prompts still carries the output of the project check, up to 40,000 characters of log. shortEvent drops `text` for every event; a run's report stays. EventDetails shows an event's `text` with RawText when there is one, so a failed check can be read. The count limits hold before the events are validated: the arrays of phases, events, steps, findings and inputs have a max in the schema, checked before their items (`z.array(z.unknown()).max(n).pipe(z.array(item))`), and too many gives the "large" message.
2. trace-db.ts: when the body of a text has expired, keep the reference with its hash and leave `size` out (optional in TraceText and in the file schema), so the viewer says that the text is gone. RawText leaves the size out of its label then. A row whose data is not valid JSON is read as null data, not as an error of the whole job.
3. trace-run.ts: a missing or unknown severity is "high", as in gate.mjs, never "low". A run with no outcome and no end has `outcome` "no end recorded" and failed true when its last event is older than one hour; a younger one is still running and not failed. runEvent gets the current time as a parameter.
4. Items 1 to 3 and the traces.ts part of this one are already in the files: run their tests, do not write them again. Still to do:
   - plugin.ts line 171, in the options of tracesHandler for /api/traces: replace `isRemote(req, { hub: hubOpts.hub })` with `isRemote(req, { hub: true })`. Today, without hub mode, isRemote answers false for a request that came through a proxy (X-Forwarded-For), so the traces are served to it. Only this route changes. In tests/traces-route.test.ts, a request with X-Forwarded-For of another machine is refused by the handler built with that same check.
   - RawText.tsx takes a third format, `plain`, shown in a `<pre>` as it is; EventDetails uses it for the output of a check, which is a log and not Markdown.

Files: src/server/plugin.ts, src/app/trace/RawText.tsx, src/app/trace/EventDetails.tsx, src/core/trace.ts (optional), src/core/trace-file.ts (optional), src/core/trace-run.ts (optional), src/core/trace-job.ts (optional), src/server/trace-db.ts (optional), src/server/traces.ts (optional), tests/trace-file.test.ts (optional), tests/trace-run.test.ts (optional), tests/trace-db.test.ts (optional), tests/traces-route.test.ts (optional), tests/trace-job.test.ts (optional)
