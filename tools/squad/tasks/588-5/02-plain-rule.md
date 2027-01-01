# 588-5 02: the rule without extra parts

Rules: English only; edit only the files named in `Files:`; TypeScript strict; change no existing expectation.
Read src/app/trace/judge.ts (`editsAfter`, `judge`), tests/trace-judge.test.ts (the last `describe`).
Reuse: nothing new.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. src/app/trace/judge.ts, `editsAfter`: remove the doc comment, the function is not exported; remove `e.kind !== 'commit' &&`, a commit has no run and so no steps.
2. `judge`: take the latest verdict without a new sort if `lastVerdicts` cannot give it in order; the events are already sorted by end, so the latest is the last event of `events` that is the event of one of the verdicts. No other change of behaviour.
3. Append to that `describe`: a coder run from 1 to 9 whose edit ends at 3, and a reviewer that approves from 4 to 5: `yes`. The same coder run with a second edit that ends at 7: `not yet`, with the reviewer's event and the coder's event. The same two cases with a passed gate at 5 in place of the reviewer.

Files: src/app/trace/judge.ts, tests/trace-judge.test.ts
