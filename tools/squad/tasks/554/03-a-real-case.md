# 554 03: the local commit is on main

Rules: English only; edit only the files named in `Files:`; no new comments.
Read tests/squad-pack.test.ts: `beforeEach`, and the case `keeps the local base when it has commits origin/main does not have (#554)`.
Reuse: the `git` helper of the file; `git(repo, 'checkout', '-q', 'main')` as in the case of #452.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#554, review): `beforeEach` leaves HEAD on `feat`, so the commit `local` of that case lands on `feat` and `main` stays equal to `origin/main`. The case passes without trying a local `main` that is ahead.

1. In that case, check out `main` before writing `src/local.ts`, so `main` has the extra commit. Also expect `localSha` not to be `base`, and the pack not to hold `src/local.ts`.

Files: tests/squad-pack.test.ts
