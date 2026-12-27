# 534 14: where the time of a run goes, and what is read again

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisTime.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/workRows.ts, src/app/trace/stats.ts lines 1-60, src/core/trace.ts lines 1-60, src/app/trace/Analysis.tsx, tests/trace-work.test.ts lines 1-50.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): inside a run nothing says how much time went to the model, to the tools or to neither, nor that the same file is read by run after run.

1. New src/app/trace/runTime.ts, pure:
   - `runTimes(events)`: one row for each agent whose runs have steps with a duration: total of its runs, `model` and `tools` (busy() of the calls and of the tools, inside each run, time covered by both counts as tools), `other` the rest, never negative. Runs rebuilt from old records are left out and counted in `rebuilt`.
   - `rereads(events)`: for each target of a tool whose name starts with `read`: `runs` (runs that read it), `reads`, `events`; only the files read by 2 runs or more, most runs first, at most 12, and `files` the count of all of them.
   - `repeats(events)`: calls of a tool with the same name and the same input hash twice or more inside one run, for tones other than check: `{ extra, total, events }`.
2. AnalysisTime.tsx: a second card `Where did the time of the runs go?`, a Bar for each agent with model TONE.read, tools TONE.edit and neither var(--line), label the total, a Legend, and under it the rebuilt runs left out when there are some.
3. New src/app/trace/AnalysisReads.tsx, used in the Work section: `What was read again and again?`, note `Files read by more than one run. A file that every run reads could be given to it from the start.`: a Bar for each file, label `<n> runs`, the last two parts of the path as its name with the whole path as title; the name is a button that picks the runs. Under it, when there are repeats: `<extra> of <total> tool calls repeated one already made in the same run.`
4. Tests in tests/trace-runtime.test.ts: overlap of a call and a tool, a rebuilt run, a file read twice by one run is not listed, the same check run twice is not a repeat.

Files: src/app/trace/runTime.ts, src/app/trace/AnalysisTime.tsx, src/app/trace/AnalysisReads.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/Analysis.tsx (optional), tests/trace-runtime.test.ts, tests/trace-charts.test.ts (optional)
