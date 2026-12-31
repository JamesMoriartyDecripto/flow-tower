# 588 07: a tower named by its folder, and nodes that match a role

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/cli/record.ts, src/core/claude-job.ts (`nodeOf`, `claudeJob`), src/core/claudeCode.ts (the event of an Agent call: `agent`, `role`, `message`), src/core/events.ts (`eventMatches`), tests/record-cli.test.ts, tests/claude-job.test.ts.
Reuse: `towerIn` in src/cli/record.ts, `nodeOf` in src/core/claude-job.ts, `eventMatches`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588), both seen on the example `devops-studio`:
- `flow-tower record claude-code <log> --tower devops-studio` fails with "is not a tower file": `towerMatches` gives the folder of an example, and `towerIn` looks for that path among the files.
- Its nodes match their subagents with `match: ["role:devops*cicd*"]`. The live events of Claude Code carry the description of the subagent as `role` and as `message`; `nodeOf` gives only the agent, so no node is found.

1. src/cli/record.ts, `towerIn`: when the path is a folder, the tower is the one whose file is directly in it. None: `<folder>: no tower file in this folder`. Several: `<folder> holds several towers: <file names>: pass one of them`. A path of a file works as today. The last printed line keeps the path the command found.
2. src/core/claude-job.ts, `nodeOf`: takes the description of the subagent too, and the event it builds carries it as `role` and as `message` when there is one. The main agent has neither.
3. Append to tests/record-cli.test.ts: a folder with one tower and a nested one in a sub-folder records under the first; a folder with two towers names both and writes nothing; `--tower devops-studio`, by name, with a subagent whose description is `devops cicd review`, gives a run whose node is not null.
4. Append to tests/claude-job.test.ts: a node with `match: ["role:shop*review*"]` is found for a subagent of type `general-purpose` with the description `shop cart review`, and not for one with another description.

Files: src/cli/record.ts, src/core/claude-job.ts, tests/record-cli.test.ts, tests/claude-job.test.ts
