# 559-21: two comments of the pack become names

Rules: English only; edit only the file named below; no comment but the kinds the style rules keep; no lint or type suppression.
Read tools/squad/pack.mjs (from line 180).
Start editing after reading it: it is all you need.
Verify: `run typecheck`, then `run test` on tests/squad-pack.test.ts and tests/squad-pack-context.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. The comment `--context without --paths takes the whole change...` above `wholeChange` goes.
2. The comment `The reserve counts every name in the Left out line...` goes, and the constant `reserve` becomes `everyNameLeftOut` where it is made and used. No other change.

Files: tools/squad/pack.mjs
