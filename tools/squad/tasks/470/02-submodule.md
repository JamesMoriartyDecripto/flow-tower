# 470-02: a submodule keeps its own folder name

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-init.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read src/cli/squad-detect.ts (projectName), tests/squad-init.test.ts (the #470 test).

Why (lead review): in a git submodule --git-common-dir is `<super>/.git/modules/<name>`, so projectName returns `modules`.

1. In projectName use the common dir's parent only when the common dir's basename is `.git`; otherwise return basename(project). Extend the comment in one sentence (a submodule's git folder lives under the superproject's .git/modules).
Append to tests/squad-init.test.ts: a repo `super` with a submodule added from another temp repo at `libs/api` (`git -c protocol.file.allow=always submodule add <path> libs/api`, committed); detectConfig on `super/libs/api` gives tower 'api squad'. { timeout: 20000 }.
Files: src/cli/squad-detect.ts, tests/squad-init.test.ts
