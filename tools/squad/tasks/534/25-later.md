# 534 25: what happened after the gate or the merge counts

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/voice/trace-report.ts lines 262-285, src/app/trace/judge.ts, src/app/trace/causes.ts lines 130-170, src/app/trace/nodeRows.ts, src/app/trace/AnalysisAnswers.tsx lines 84-215, src/app/trace/AnalysisModels.tsx (the speed card), src/app/trace/words.ts (costText), tests/trace-judge.test.ts, tests/trace-nodes.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on each test file below, one at a time; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534, review): the page can say Yes when the record says otherwise at its end, and a cost nobody recorded reads as $0.

1. judge: the last merge and the last passed gate are weighed against what ended after them, in one place for both:
   - a later check that failed: `not yet`, `Merged, but a later check failed.` or `The gate passed, but a later check failed.`;
   - else a reviewing agent whose last verdict ended later and asks for changes: `not yet`, `Merged, but reviewer asked for changes later.` or `The gate passed, but reviewer asked for changes later.`, with the agents' names;
   - else `yes`, with the lines of today. Other failures after a merge, such as a model run, no longer change the answer.
   The events are the merge or gate and the ones that changed the answer. A gate that said no, with no merge, reads as now.
2. lastVerdicts is exported from judge.ts and `well` in causes.ts uses it in place of its own copy.
3. nodeRows: `lost` keeps an unknown cost unknown: it is a Cost, as `cost` is, and the table shows it with costText; a node with no failed run shows $0.000 as now. The scores of the proposals use the known part. The voice report (trace-report.ts) says it with costText too.
4. nodeRows: the proposal about dropped objections carries only the runs that raised a dropped one, and the one about failed tool calls only the runs with a failed tool step.
5. AnalysisModels: the note of the speed card adds: `Tokens a second leaves out very short calls.`
6. Tests for 1, 3 and 4: a merge and a gate, each with a later failed check, with a later request for changes, with a later approval, and with a later failed run.

Files: src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/nodeRows.ts, src/app/voice/trace-report.ts, src/app/trace/AnalysisAnswers.tsx, src/app/trace/AnalysisModels.tsx, tests/trace-judge.test.ts, tests/trace-nodes.test.ts, tests/trace-causes.test.ts (optional), tests/trace-answers.test.ts (optional), tests/trace-models.test.ts (optional), tests/trace-charts.test.ts (optional), tests/voice-trace-report.test.ts (optional)
