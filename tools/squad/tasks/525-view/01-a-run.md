# 525-view 01a: the rows of one run become one event

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
src/core/trace.ts (types), src/core/trace-job.ts (half of the work, unused so far), the report lines of tools/squad/run.mjs and the new case in tests/squad-trace-run.test.ts are already there from a first attempt: read them, do not start over, and leave run.mjs and its test as they are when their test passes.
Verify: `run typecheck`, `run test` on tests/trace-run.test.ts and tests/squad-trace-run.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the viewer needs one neutral shape for a job, whatever system recorded it. Jobs from before the recorder were rebuilt from logs, and the viewer must say so.

1. src/core/trace.ts: TraceRun gains `calls: number` and `rebuilt: boolean`, TraceStep gains `untimed: boolean` and `cut: boolean`, TraceEvent gains `url?: string`. Move everything of src/core/trace-job.ts except sameFile and fileKey (they go away, the next step writes them) to the new src/core/trace-run.ts, delete src/core/trace-job.ts, and export `runEvent` and `plainEvent` from trace-run.ts.
   - `calls`: data.calls of the run's row of kind import when it is a number, else the number of its call rows. `rebuilt`: the run has an import row. `untimed`: data.imported is true. `cut`: data.cut is true.
   - plainEvent: `who` is data.who when it is person or script; else person for a decision, script otherwise. `url` only when data.url starts with https:// or http://. failed when status is error, for any kind.
2. tests/trace-run.test.ts: small hand-written rows for a full run, a run with no end, a rebuilt run, a failed tool, `data` that is a string, a person's comment with a link, a `javascript:` link (left out).

Files: src/core/trace.ts+, src/core/trace-run.ts+, src/core/trace-job.ts, tests/trace-run.test.ts+, tools/squad/run.mjs, tests/squad-trace-run.test.ts
