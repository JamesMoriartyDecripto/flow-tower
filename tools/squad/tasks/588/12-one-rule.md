# 588 12: what a recording replaces, in one rule for each kind of job

Rules: English only; edit only the files named below; plain functions; no new comment except the doc comment of `replaceJobs`, brought up to date; append to the existing test files, and change only the cases that state the old rule; invented names in the tests.
Read tools/squad/trace-store.mjs (`replaceJobs`), src/cli/record.ts (`saveJobs`, `recordClaude`, `recordRows`), src/core/claude-log.ts (`promptOf`), tests/squad-trace-store.test.ts (`describe('replaceJobs (#588)')`), tests/record-cli.test.ts.
Reuse: `deleteEventsStmt` and `deleteRunsStmt` in tools/squad/trace-store.mjs.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): `replaceJobs` also deletes by run id and event id in the same source and job, whatever the project, for a session whose project changed. Two projects of one system can have the same job name and the same ids (`build`, `build/1`): recording the second then removes the first without a word. And a row of the old recording that the new one does not have stays under the old project.

1. tools/squad/trace-store.mjs: `replaceJobs(jobs, { anyProject = false } = {})`. The three deletes by id, and their statements, go away.
   - By default the rows with the same source, project and job are replaced, and nothing else: an id that any other job holds makes the insert throw, and nothing is written.
   - With `anyProject: true` the rows with the same source and job are replaced, in every project: for a source whose job names are unique by themselves.
   All the deletes still come before the first insert, in the same transaction.
2. src/cli/record.ts: `recordClaude` saves with `anyProject: true`, because a session id is unique; `recordRows` does not.
3. src/core/claude-log.ts: a prompt line whose text is empty or only spaces opens no turn and is not added to one.
4. Tests. The case "recorded under another project replaces" now passes `anyProject: true`, and also shows that an event the new recording does not have is gone. New: without the option the same job name and run id under another project throws, and the first job is as it was; through the command, two `record rows` files with the same job and ids and another project: the second exits 1 and the first job is still there. In tests/claude-log.test.ts: a user line with an empty text opens no turn.
5. Points 1 to 4 are already in the working tree: keep that work, read it, and finish what is missing.
6. src/cli/record.ts, `towerIn`: a tower that has an issue of level `error` (`tower.issues`, as src/cli/validate.ts reads them) is refused: `<file>: <message of the first error>; run flow-tower validate`, exit 1, nothing written. A broken file is loaded today under its file name, and its job would never be found again. Append a case with the text `name: [broken` to tests/record-cli.test.ts.

Files: tools/squad/trace-store.mjs, src/cli/record.ts, src/core/claude-log.ts, tests/squad-trace-store.test.ts, tests/record-cli.test.ts, tests/claude-log.test.ts
