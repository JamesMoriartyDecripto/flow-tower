# 595 13: the real update starts from two folders

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep.
Read scripts/check-pack.js: `run`, `must` and the step `a global install updates itself`.
Reuse: `must`, `step`, `work`, `globalEnv`, `spawnSync`.
Verify: `run check`; then `finish` with the output and a `Known gaps:` line. The lead runs `npm run check:pack`.

Why (#595, first run on Windows in CI): npm ended with `EBUSY: resource busy or locked, rename …\node_modules\flow-tower`. `run` starts every program through cmd.exe on Windows, and that cmd.exe stays in the folder given as `cwd`, here the package folder that npm must rename. The update itself moves out of it, the shell around it cannot.

1. scripts/check-pack.js: `run` takes one more option, off by default, to start the program with no shell. It is used for the update child only, which is `process.execPath` and needs none. Its words are then passed as they are, with no quotes added.
2. The step becomes two, each with its own result line, sharing one helper: `a global install updates itself`, started from `work`, as a person does; and `a global install updates itself from inside its own folder`, started from the package folder. The helper installs the tarball, sets version 0.0.1, runs the update and makes the same checks as today. The script file it writes is in `work`, not in the package folder.

Files: scripts/check-pack.js
