# 554 01: a local base behind its origin

Rules: English only; edit only the files named in `Files:`; plain functions; no new comments; append new cases, change no existing expectation.
Read tools/squad/pack.mjs, tests/squad-pack.test.ts.
Reuse: the `git` helper of tools/squad/pack.mjs and its `merge-base` call (#452); `beforeEach`, `git` and `run` of tests/squad-pack.test.ts, which already passes `--base main`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#554): `squad.json` says `"base": "main"`. With the local `main` behind `origin/main` and the branch started from `origin/main`, the diff of the pack also holds the pull requests already merged, and the review judges code that is not of this branch.

1. tools/squad/pack.mjs: after the base is known to be a commit and before `mergeBase` is computed, when `base` is a local branch (`refs/heads/<base>` exists), `refs/remotes/origin/<base>` exists, the two name different commits and the local one is an ancestor of the one of origin, use `origin/<base>` as the base from there on, and write one line to stderr: `<base> is behind origin/<base>: using origin/<base>`. In every other case nothing changes: no such remote branch, equal commits, a local branch with its own commits, a base that is a sha or already `origin/...`. No fetch.
2. tests/squad-pack.test.ts, append cases; `git update-ref refs/remotes/origin/main <sha>` makes the remote branch without a remote:
   - `main` stays at the first commit, `origin/main` has one more commit that adds `src/merged.ts`, the branch starts from `origin/main` and adds `src/own.ts`: the pack holds `src/own.ts` and not `src/merged.ts`, and stderr is exactly the line above;
   - `origin/main` at the same commit as `main`: stderr is empty;
   - `main` has a commit that `origin/main` does not have: stderr is empty and the merge base in the pack is the one with `main`.

Files: tools/squad/pack.mjs, tests/squad-pack.test.ts
