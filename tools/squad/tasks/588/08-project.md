# 588 08: a session in a worktree or a sub-folder counts for its project

Rules: English only; edit only the files named below; TypeScript strict; plain functions; append to the existing test file, never rewrite it; invented names in the tests.
Read src/cli/record.ts (`recordClaude`), tools/squad/ledger.mjs (`projectOf`), tests/record-cli.test.ts.
Reuse: `projectOf` in tools/squad/ledger.mjs, the rule the squad's own records follow.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the project of a session is the last folder of its `cwd`. A session started in a git worktree or in a sub-folder then gets another project than its tower, and Trace lists it under "Recorded in other projects".

1. src/cli/record.ts: `project` is `projectOf(<cwd of the log>)`. It gives the main checkout's folder for a worktree and for a sub-folder, and the folder's own name outside git or when the folder is gone. The fallback for a log without `cwd` stays as it is.
2. Append to tests/record-cli.test.ts: a log whose `cwd` is a sub-folder of a temporary git repository named `my-shop` gives the project `my-shop`; one whose `cwd` does not exist gives the last folder of that path.

Files: src/cli/record.ts, tests/record-cli.test.ts
