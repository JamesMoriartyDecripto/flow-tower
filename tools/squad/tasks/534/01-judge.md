# 534 01: did it work?

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/stats.ts lines 1-110, src/app/trace/words.ts, src/core/trace.ts lines 1-82, src/core/trace-run.ts lines 105-150, tests/trace-stats.test.ts lines 1-80, tests/trace-core.test.ts (only its helpers, if it exists). All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): Analysis describes a job and never says whether it succeeded. This step is pure: the answer, by fixed rules, from what was recorded.

1. src/core/trace-run.ts, plainEvent: an event of kind `gate` whose data has `reasons` (a list of texts) takes them, joined by `; `, as its note.
2. New src/app/trace/judge.ts. `interface Judged { answer: 'yes' | 'not yet' | 'no' | 'not recorded'; line: string; events: TraceEvent[] }`. `judge(job)` looks at the whole job, never at a range, and takes the first rule that fits, on events sorted by end:
   - a `merge` and nothing that failed after it: yes, `Merged: <title>.`
   - the last `gate` ok: yes, `Ready to merge: every check of the gate passed. No merge is recorded.`
   - the last `gate` failed: not yet, `The gate said no: <note>.` (without a note: `The gate said no.`)
   - the last `check` failed: no, `The last check of the project failed.`
   - the last verdict of some reviewing agent is `changes`: not yet, `<agents> still asked for changes at the end.`
   - the last `check` ok, or every last verdict `approve`: yes, `The last check passed` and `the reviews approved`, whichever apply, joined with ` and `.
   - the last run did not finish: no, `The last run did not finish.`
   - else not recorded, `The records do not say how it ended.`
   `events` are those the rule read.
3. `openItems(job)`: `{ text, events }[]`: objections postponed, objections with no recorded outcome (only in the jobs that record at least one outcome, otherwise one line `What became of the <n> objections was not recorded.`), each with its count in the text and the runs that raised them.
4. Tests in tests/trace-judge.test.ts: each rule, the order between them (a gate that failed and then a merge is yes; a check that failed after the merge is no), an empty job, a job with no reviews and no checks.

Files: src/core/trace-run.ts, src/app/trace/judge.ts+, tests/trace-judge.test.ts+
