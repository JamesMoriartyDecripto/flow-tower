# 554 02: the pack names the base it used

Rules: English only; edit only the files named in `Files:`; no new comments; change no existing expectation unless an item says so.
Read tools/squad/pack.mjs, tests/squad-pack.test.ts (the three cases of #554).
Reuse: `diffBase` in tools/squad/pack.mjs.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#554): after step 01 the diff is taken from `origin/main`, but its heading `(merge base of ${base} and HEAD)` and the two error messages of `merge-base` still name `main`.

1. tools/squad/pack.mjs: use `diffBase` in the heading of the diff and in the two messages of the `merge-base` failure.
2. tests/squad-pack.test.ts: in the case `uses origin/main when the local main is behind it`, also expect `(merge base of origin/main and HEAD)` in stdout.

Files: tools/squad/pack.mjs, tests/squad-pack.test.ts
