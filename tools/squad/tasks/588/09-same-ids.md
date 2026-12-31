# 588 09: a job recorded again is found by its ids too

Rules: English only; edit only the files named below; plain functions; append to the existing test files, never rewrite them; invented names in the tests.
Read tools/squad/trace-store.mjs (`replaceJobs`, `redactAll`), tests/squad-trace-store.test.ts (`describe('replaceJobs (#588)')`), tests/record-cli.test.ts, src/cli/record.ts, src/core/claude-log.ts, src/core/claude-job.ts, bin/commands.js.
Reuse: `redactAll` of tools/squad/redact.mjs, already imported by the store; the prepared statements of `storeOf`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588), two findings of the review, both checked:
- A session recorded from a git worktree, then recorded again after the worktree was removed, gets another project (the folder is gone, so its own name is used). Its ids are the same, `replaceJobs` deletes only by source, project and job, and the insert fails on the primary key: nothing can be recorded any more.
- Ids and job names are redacted when they are written, but not when they are compared: a job named with a path of the user's home is not found again, and its runs never get their end.

1. tools/squad/trace-store.mjs, `replaceJobs`:
   - at its start, source, project, tower and job of each job, `id` and `parentId` of each run, `id` and `runId` of each event go through the redaction once; every later use (delete, insert, end of a run) takes those values. The long texts are not redacted twice.
   - before any insert, and after the deletes by job, it also deletes, for the same source only: the runs with one of the new run ids, the events of those runs, and the events with one of the new event ids. All the deletes of all the jobs come before the first insert, so two equal ids inside one call still throw, and so does an id that belongs to another source.
2. Remove the doc comments on functions and constants that are not exported in src/cli/record.ts (its comment at the top of the file stays), src/core/claude-log.ts and src/core/claude-job.ts, and the comment over the entry `record` in bin/commands.js. Change no code there.
3. Append to tests/squad-trace-store.test.ts: the same runs recorded under another project replace the first ones, with no row left of the old project; the same id under another source throws and changes nothing; a job, a run id and an event id that hold `/home/alex/shop`, recorded twice, give one run, with its end and its outcome.
4. Append to tests/record-cli.test.ts: a log whose `cwd` is a git worktree is recorded, the worktree folder is removed, and it is recorded again: exit 0 and the same number of runs.

Files: tools/squad/trace-store.mjs, src/cli/record.ts, src/core/claude-log.ts, src/core/claude-job.ts, bin/commands.js, tests/squad-trace-store.test.ts, tests/record-cli.test.ts
