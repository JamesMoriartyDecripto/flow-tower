# 529 08: four answers that did not match the records

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change.
Read src/app/voice/trace-report.ts, src/app/voice/trace-act-tools.ts lines 40-62 and 190-225, src/app/trace/workRows.ts lines 64-87, src/app/trace/view.ts (trackOf), tests/voice-trace-report.test.ts, tests/voice-trace-tools.test.ts, tests/trace-work.test.ts lines 1-70. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the three test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#529): twenty real questions were asked about a real job and compared with its records. The most edited file was wrong, the prompt of a run was reported missing though it is there, and two answers were unclear.

1. workRows.ts, fileTable: the rows are sorted by the number of runs that edited the file, then by the phases that touched it, then by objections. A file edited nineteen times in one phase comes before one edited thirteen times in four. Say so in the comment.
2. The recorder names the prompt of a run `task`, with `role` and `skills` beside it. New `promptOf(run)` in trace-report.ts, exported: the input named `task`, else the one named `prompt`, else the first. eventReport's `texts.prompt` and textRefOf in trace-act-tools.ts both use it.
3. overview: `working` counts only the events with a run, as the Analysis page does, and is renamed `a_model_working`; `elapsed` becomes `start_to_end`.
4. The `problems` figures: a first group `did_not_finish` with one row for each role, `<n> of <runs of that role>`, the most first; and in `events` each row's label starts with the role and its value ends with the outcome when it has one: `security: <title>` and `event 61, truncated-answer`.
5. Tests: for each point, on a small job made in the test. For point 2 a run with role, skills and task gives the text of task, and one with only `prompt` gives that.

Files: src/app/trace/workRows.ts, src/app/voice/trace-report.ts, src/app/voice/trace-act-tools.ts, tests/voice-trace-report.test.ts, tests/voice-trace-tools.test.ts, tests/trace-work.test.ts, tests/voice-trace-agent.test.ts (optional)
