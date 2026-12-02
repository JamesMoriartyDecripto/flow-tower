# 303-02: the tracked check reads the path literally

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-gate.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read tools/squad/gate.mjs (readInRepo), tests/squad-gate.test.ts (the readInRepo test).

Why (lead review, measured): git ls-files reads its argument as a pathspec, so an untracked file literally named `src/*.tsx` matched the tracked `src/[id].tsx` and counted as tracked. steps.sh already passes `:(literal)` paths for the same reason.

1. In gate.mjs readInRepo pass `:(literal)${real}` to git ls-files instead of `real`, with the reason in the existing comment.
Append to tests/squad-gate.test.ts (timeout 20000): a committed `src/[id].tsx` and an untracked file named `src/*.tsx`: readInRepo returns the text for the first and null for the second.
Files: tools/squad/gate.mjs, tests/squad-gate.test.ts
