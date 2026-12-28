# 552-05: each new browser test sees all its events, and only its own

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (an existing case changes only where this task says so).
Read e2e/live.spec.ts, e2e/fixtures.ts lines 1-50.
Reuse: `postLiveEvents` at the top of e2e/live.spec.ts, `ws`, `tower`. Search before writing a helper.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after; the lead runs the browser tests.

`postLiveEvents` gives every event the same `call`, and the server drops a second start of one call as a repeat: of six events one arrives. The cases of the file also run side by side on one server, so the events of the first case, posted to the same tower, appear in the panel of the others.

1. `postLiveEvents`: each event has a `call` of its own (the tag and its index). It takes the prefix of the example to open as a parameter: the case that goes to Trace and Analysis uses `docs-qa/`, the case at 683x384 uses `fraud-desk/`; no other case of the file opens them. Where a parameter list grows past three, take one object.

Skills: tests
Files: e2e/live.spec.ts
