# 551-17b: the browser test clicks where the flow is drawn

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read e2e/analysis.spec.ts lines 40-60.
Reuse: the locator already in the spec. Search src/app before writing a rule or a helper.
Verify: `run typecheck`, then `run test` on the unit test files named below, if any; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after, the lead runs the browser tests.

The case `a click on a band of a flow` clicks the centre of the box of a curved band, where nothing is drawn, and waits until the timeout.

1. e2e/analysis.spec.ts: the case clicks the first node of the flow, `section[aria-label="Money"] g.mark.pick rect`, and its name says a node of a flow.

Skills: tests
Files: e2e/analysis.spec.ts
