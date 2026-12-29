# 559-28: the output budget no longer cuts good answers

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file.
Read tools/squad/oneshot.mjs, tests/squad-truncated.test.ts (lines 1 to 60 and 155 to 185).
Verify: `run typecheck`, then `run test tests/squad-truncated.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Reasoning tokens count against `max_tokens`. At 16000 the recorded reviews that were cut all stopped at exactly 16000, while finished ones reach 45000.

1. `sharedSettings` in oneshot.mjs: `max_tokens` is 64000. `withBudget` stays: its double, 128000, is the output limit of the Claude models.
2. In the test of the reply cut at the budget, the first request asks for 64000 and the retry for 128000. The fake usage numbers and the texts that repeat them follow the new budget.

Files: tools/squad/oneshot.mjs, tests/squad-truncated.test.ts
