# 588 10: the type of a recorded job at the call of the store

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no change of behaviour.
Read src/cli/record.ts (`saveJobs`, `recordRows`), src/core/claude-job.ts (`RecordedJob`), src/core/trace-run.ts (`toneOf`).
Reuse: `RecordedJob`, exported by src/core/claude-job.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.

Why (#588): two findings of the review.
1. src/cli/record.ts: `saveJobs` takes `RecordedJob[]` in place of `object[]`. When the rows checked by zod do not fit the type, widen the optional fields of `RecordedRun` or `RecordedEvent` in src/core/claude-job.ts (`mode`, `cost`, tokens that can be absent); no cast.
2. src/core/trace-run.ts: remove the doc comment on the private function `toneOf`.

Files: src/cli/record.ts, src/core/trace-run.ts, src/core/claude-job.ts (optional)
