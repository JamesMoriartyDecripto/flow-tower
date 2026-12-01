# 303-01: pack reads the checked real path; the gate verifies quotes only in tracked files

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-gate.test.ts and tests/squad-pack-paths.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read tools/squad/pack.mjs (inRepo lines 40-47, fileBlocks lines 107-113), tools/squad/gate.mjs (run line 151, readInRepo lines 164-182, its use at line 215), tests/squad-gate.test.ts.

Why (#303, security passes of #299): 1) pack.mjs checks a --files path with realRelIfAllowed, then reads `abs`, the path as named, so a symlink swapped between the check and the read is followed; gate.mjs already reads the resolved path. 2) The gate's dirty check ignores untracked files, so a finding that quotes a file HEAD does not track verifies against code that was never reviewed.

1. pack.mjs inRepo: keep the value realRelIfAllowed returns and return `abs` as `resolve(realpathSync(REPO), real)` (import realpathSync if missing), with a one-line comment (the same rule as gate.mjs readInRepo).
2. gate.mjs: export readInRepo. After realRelIfAllowed returns `real`, read the file only when git tracks it: `git ls-files --error-unmatch -- <real>` in repo through execFileSync with stdio ignored; a throw means untracked and the text stays null (the finding is then unverified, as for a missing file). Extend the comment above readInRepo in one sentence.
Append to tests/squad-gate.test.ts (each it with { timeout: 20000 }): in a temp git repo with a committed file a.txt and an untracked file b.txt, readInRepo(repo)('a.txt') returns its text and readInRepo(repo)('b.txt') returns null.
Files: tools/squad/pack.mjs, tools/squad/gate.mjs, tests/squad-gate.test.ts
