# 534 26: a job whose last run failed, and four sentences

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/words.ts, tests/trace-judge.test.ts, tests/trace-causes.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on each test file below, one at a time; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534, review): a job whose last run crashed, with no check, verdict, gate or merge, reads "The records do not say how it ended.", though they do.

1. judge, the last rule: when the last run failed (`failed` of its event, or the outcome `no end recorded`), the answer is `no` and the line `The last run did not finish: it crashed.`, with the words of its outcome. OUTCOME_WORDS moves from causes.ts to words.ts as `outcomeWords(outcome)`, used by both; the words read right after "it" (`it crashed`, `it gave an empty answer`, `it stopped at the step limit`, `it was interrupted`, `its answer was cut at its limit` as a whole). With no known outcome the line stays `The last run did not finish.` The lines of causes.ts keep their present wording.
2. judge: when a gate passed after a recorded merge, the line is `Merged, and a later gate passed too.` with both events: it must not say that no merge is recorded.
3. judge: when reviewers still ask for changes at the end, the events are only those of the ones who asked.
4. well(): `No serious objection was right.` only when every serious objection has the outcome `dropped`, or when there is none and at least one objection was decided. A postponed or undecided one removes the sentence.
5. causes, seriousOpen: with one: `1 serious objection was right or is still open.`; with more: `3 serious objections were right or are still open.`
6. judge.ts: Verdict is exported; the comment of judgeAfter, which is private, goes.
7. Tests for 1 to 5.
8. Points 1 to 7 are already done in the working tree: keep them. Left to do: two cases of tests/voice-trace-report.test.ts expect the old words of point 5; give them the new ones.

Files: src/app/trace/judge.ts, src/app/trace/causes.ts, src/app/trace/words.ts, tests/trace-judge.test.ts, tests/trace-causes.test.ts, tests/voice-trace-report.test.ts, tests/trace-words.test.ts (optional)
