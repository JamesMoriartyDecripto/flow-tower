# 448-15: the helper checks what it stopped and what it launched, and refuses port 5317

Rules: English only; edit only Files; write the minimum; plain functions; files under ~400 lines. Comments explain why, never what the next line does. Verify: run test on tests/verify-skill.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#454 review): `.claude/skills/verify-flow-tower/scripts/verify.mjs` decides that a PID is this run's server from `ps -o command=`; BSD `ps` (macOS) may cut a long command line to the terminal width when not given `-ww`, so `--port <n>` can be lost and `stop` refuses its own server. `stop` prints `stopped pid <n>` and exits 0 even when the port still answers after it is done. `launch` accepts any answer on the port as its server, even when its own child has already exited (another process took the port). The skill says never use port 5317, but `launch` accepts it when free.

Read .claude/skills/verify-flow-tower/scripts/verify.mjs (`commandLineOf`, `stop`, `launch`) and tests/verify-skill.test.ts.

1. `commandLineOf` runs `ps -ww -o command= -p <pid>`.
2. `stop`: after the wait (and the SIGKILL when it was ours), if `/api/workspace` on the run's URL still answers, print `FAIL port <port> still answers: not stopped` and return 1 (the home is still removed, the Vite cache kept, as today). Otherwise behave as today.
3. `launch`: the instance counts as ready only while its child process is alive; if the child has exited, report it with the server log as launch does for other failures, and return 1.
4. `launch --port 5317` prints `FAIL port 5317 is the default port of a developer's or a live hub's server: pick another` and returns 1, without spawning anything.

Tests, added to tests/verify-skill.test.ts (explicit `{ timeout }` on any test that spawns):
- `launch --port 5317` exits 1 with that message and starts no process;
- `stop` on a run whose recorded PID no longer exists while another HTTP server answers `/api/workspace` on its port exits 1 with `still answers`;
- `commandLineOf` keeps `--port <n>` for a process whose command line is over 200 characters (export it if needed).

Files: .claude/skills/verify-flow-tower/scripts/verify.mjs, tests/verify-skill.test.ts
