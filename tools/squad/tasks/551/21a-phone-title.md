# 551-21a: the phone test looks for a title of the new page

Rules: English only; never touch secret files; edit only the file named below; no comment; no lint or type suppression; never rewrite or empty an existing test file.
Read e2e/trace.spec.ts lines 230-243, e2e/analysis.spec.ts lines 15-20.
Reuse: the heading that e2e/analysis.spec.ts:18 looks for.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The lead runs the browser tests.

The case `on a phone-sized window nothing in the trace is wider than the window` waits for the heading `Did it work?`, which the new Analysis does not have.

1. e2e/trace.spec.ts: wait for the heading `What to improve` in its place, with the same `exact: true`. Nothing else changes.

Skills: tests
Files: e2e/trace.spec.ts
