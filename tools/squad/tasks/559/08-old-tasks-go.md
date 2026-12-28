# 559-08: a new plan removes the task files of the old one

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-deps.mjs (`discard`, `writeTasks`), tools/squad/runner-core.mjs (`runSteps`, `replan`), tests/squad-runner-steps.test.ts, tests/squad-runner-recover.test.ts.
Reuse: `discard` and the task folder path that `writeTasks` builds (give it one small function both call); `rmSync` from node:fs.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`squad init` writes `tools/squad/tasks/*` in a project's .gitignore (src/cli/squad.ts:43), and `git clean -fd` keeps ignored files. So after a new plan the old red task and the ones after it are still in the folder, and steps.sh runs every .md file there: the old plan runs again beside the new one.

1. runner-deps.mjs: `discard(path, n, names)` also deletes the named task files from the issue's task folder, after the reset and the clean; a name that is not there is no error. It removes only those names, never the folder.
2. runner-core.mjs: the replan gives it the names of the tasks from the red one to the end of the list. The tasks of the green steps stay, since steps.sh skips them.

Tests. In tests/squad-runner-steps.test.ts, with a real git repository in a temporary folder and the real git: .gitignore holds `tools/squad/tasks/*` and `node_modules`; there is one commit, a changed tracked file, an untracked file, an ignored node_modules file and the tasks 01, 02 and 03 of issue 7; `discard(repo, 7, ['02-b.md', '03-c.md', '04-none.md'])` restores the tracked file, removes the untracked one and tasks 02 and 03, and keeps task 01 and node_modules. Give it `{ timeout: 20000 }`, and set the git user in the repository's own config. In tests/squad-runner-recover.test.ts: with a plan of three steps whose second is red twice, `discard` gets the names of the second and the third task only.

Skills: tests
Files: tools/squad/runner-deps.mjs, tools/squad/runner-core.mjs, tests/squad-runner-steps.test.ts, tests/squad-runner-recover.test.ts
