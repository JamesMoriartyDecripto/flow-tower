# 530 06: the voice sees the same jobs

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/voice/{trace-tools,toolset,trace-prompt}.ts, src/app/trace/scope.ts, src/app/voice/tools.ts lines 383-393, tests/voice-trace-tools.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): trace_jobs lists every job on the machine and trace_open_job opens any of them.

1. trace_jobs lists what the job select lists: `own`, then `others` with their project, then the imported files of this tower. trace_open_job takes only those. A question about a job of another tower gets an error that names that tower and says to open it first with open_project.
2. With no job of this tower the tools say that nothing is recorded for it, with its name. The prompt says never to answer about another tower's jobs.
3. tools.ts, runToolAsync, navigate to trace or analysis: with no job of this tower the screen still goes there, where the empty panel is, and the answer is `{ done, note }` whose note says that nothing is recorded for the tower, with its name. It is no longer an error after the screen has moved.
4. Tests: a job of another tower is not listed and cannot be opened; one of another project is listed with its project; navigate with no job answers done with the note.

Files: src/app/voice/trace-tools.ts, src/app/voice/trace-prompt.ts, src/app/voice/tools.ts, tests/voice-trace-tools.test.ts, src/app/voice/toolset.ts (optional), tests/voice-trace-agent.test.ts (optional)
