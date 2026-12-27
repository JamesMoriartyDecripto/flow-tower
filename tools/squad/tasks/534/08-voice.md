# 534 08: the voice answers from the same results

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/voice/trace-report.ts, src/app/voice/trace-tools.ts lines 1-60, src/app/voice/trace-prompt.ts, src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/nodeRows.ts, src/app/trace/normal.ts, tests/voice-trace-tools.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): the page and the voice must give the same answer to the same question.

1. trace-report.ts, overview(): in place of remarks, `did_it_work` (answer and line), `still_open`, `went_well`, `went_wrong`, `to_improve` (text and look) and `compared_with_earlier_jobs` (rows, or the number of earlier jobs). Texts are cut and lists capped as the others are.
2. figures(), topic `problems`: the group `remarks` becomes `went_wrong`, from the same function. A new topic `nodes`: one row for each node with its runs, finished, cost, lost, objections raised and right.
3. trace-tools.ts and trace-prompt.ts: the new topic, and one line that says where the answers to "did it work", "what should I improve" and "is this normal" are.
4. JobView gets the listed jobs, optional, for the comparison; its caller passes them from the trace store.
5. stats.ts: remove remarks() and what only it uses, with its tests, if nothing else calls it (`grep` once).
6. Tests in tests/voice-trace-tools.test.ts or the test file of trace-report: each new field, on a small job.

Files: src/app/voice/trace-report.ts, src/app/voice/trace-tools.ts, src/app/voice/trace-prompt.ts, src/app/trace/stats.ts, tests/trace-stats.test.ts, tests/voice-trace-tools.test.ts, tests/voice-trace-report.test.ts (optional), tests/voice-trace-agent.test.ts (optional), src/app/voice/trace-act-tools.ts (optional)
