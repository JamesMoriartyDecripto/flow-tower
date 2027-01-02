# 588-5 01: files changed after the approval

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; change no existing expectation: append new cases.
Read src/app/trace/judge.ts, src/core/trace.ts (`TraceStep`, `TraceEvent`), tests/trace-judge.test.ts.
Reuse: `laterSetback` and `lastVerdicts` in src/app/trace/judge.ts. Every event is already sorted by its end in `judge`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): five recorded jobs read "The last check passed and the reviews approved." although an agent edited a file after the last approval, so nobody reviewed that change.

An edit after a moment is a step of a run with `tone: 'edit'`, not `failed`, whose own `end` is later than that moment. The end of the run does not count: a long run can edit before a review and finish after it. A `commit` event does not count: many projects commit after the approval without changing anything.

1. src/app/trace/judge.ts: one private function gives the events with such a step after a given time, and both items below use it.
2. `laterSetback`: after the failed check and the requests for changes, when there are edits after the end of the anchor: `{ answer: 'not yet', line: `${subject}, but files changed later.`, events: [anchor, ...those events] }`. It must look at all the events, not only at those that end after the anchor, and never list the anchor twice.
3. `judge`, where every last verdict is `approve`: when there are edits after the end of the latest of those verdicts, the answer is `not yet`, the line `The reviews approved, but files changed later.`, the events are that latest verdict and the events with the edits, with no `proof`. This comes before the `yes` of the checks and the reviews. With no review, nothing changes: a check alone stays `yes`.
4. Append cases to tests/trace-judge.test.ts: an edit after a passed gate, after a merge, after a good outcome, and after the last of two approvals with a passed check; an edit that came before the approval, in a run that ended after it, stays `yes`; a failed edit after it stays `yes`; a read after it stays `yes`; a commit after it stays `yes`; an edit between the two approvals stays `yes`; a new gate after the edit stays `yes`; a failed check after the gate keeps its own line even with an edit.

Files: src/app/trace/judge.ts, tests/trace-judge.test.ts
