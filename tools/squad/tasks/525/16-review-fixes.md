# 525-16: what the review and the security pass found

Rules: English only; edit only the files named below; plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; append to test files, change no existing case.
Read tools/squad/trace.mjs, tools/squad/redact.mjs, `traceFindings` in tools/squad/run.mjs, `recordedId` in tools/squad/runner-core.mjs, `runIdOf` in tools/squad/runner-deps.mjs, tests/squad-redact.test.ts, tests/squad-trace-steps.test.ts, tests/squad-runner-core.test.ts.
Verify: `run typecheck`, then `run test` on tests/squad-redact.test.ts, tests/squad-trace-steps.test.ts, tests/squad-trace-run.test.ts, tests/squad-runner-core.test.ts and tests/npm-name.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): four of the findings are real; each item says which.

1. The id of a finding is built in two places (run.mjs traceFindings and runner-core.mjs recordedId), so one can change without the other. trace.mjs exports `findingId(runId, place)`, place counted from 1, and both call it. recordedId then needs no comment: remove it, and the one above `runIdOf` in runner-deps.mjs.
2. steps.sh passes an empty --started when its clock call fails; trace.mjs reads it as 0, a check of 1970 that the next open deletes. In `add`, an empty --started is the same as none: now.
3. integrations/hub/github-actions.yml checks out `ref: v0.22.0` in a job that holds the hub token, and a tag can be moved. Use the commit: `ref: 2e50f0759006b3dc5c3c7a888367a599c9dd42ac # v0.22.0`.
4. redact.mjs keeps an unquoted password in a config file: `password: hunter2hunter2` and `password = hunter2hunter2`. Redact an unquoted value after password, passwd or passphrase and `:` or `=`, with up to 4 spaces on each side, when it has 6 to 200 characters without spaces or quotes and holds at least one digit. Every repetition stays bounded.
   Append to tests/squad-redact.test.ts: both forms lose the value; unchanged: 'password: string', 'password: process.env.PASSWORD', 'password field: required'; 300,000 characters of 'password: ' repeated take under 1.5 seconds.
5. Append to tests/squad-trace-steps.test.ts: `add` with --started '' writes an event that starts within the test's own time.

Files: tools/squad/trace.mjs, tools/squad/run.mjs, tools/squad/runner-core.mjs, tools/squad/runner-deps.mjs, tools/squad/redact.mjs, integrations/hub/github-actions.yml, tests/squad-redact.test.ts, tests/squad-trace-steps.test.ts, tests/squad-runner-core.test.ts (optional)
