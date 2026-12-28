# 551-16a: the invented job of the browser tests has what the board draws

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines.
Read e2e/analysis.spec.ts, e2e/trace-data.ts, src/core/trace-job.ts (how a call's `limited`, tokens and times are read).
Reuse: `row`, `run` and `demoJob` of trace-data.ts. Search e2e/ before writing a helper.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser suite is run by the lead after the step.

The job of the browser tests has no call with tokens and no answer cut at its limit, so TriesChart, ContextChart and SpeedChart are never drawn in a browser test.

1. e2e/trace-data.ts, demoJob: the first developer run gets four calls with start, end, input and output tokens; the reviewer run gets a call cut at its limit and a second one that ends. Nothing else of the job changes: other specs count its events, so search them and update the counts that change.

Skills: tests
Files: e2e/trace-data.ts, e2e/trace.spec.ts (optional), e2e/analysis.spec.ts (optional)
