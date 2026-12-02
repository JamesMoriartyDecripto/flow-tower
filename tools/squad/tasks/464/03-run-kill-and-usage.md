# 464-03: a run command is killed with SIGKILL; the usage lists every role

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: run test on tests/squad-run.test.ts if it exists, else node tools/squad/run.mjs --help.
Read tools/squad/run.mjs (lines 1-4, USAGE line 31, sh lines 192-196), tools/squad/roles.mjs (ROLES).

Why: execFileSync's timeout sends SIGTERM once and then waits, so a check that ignores SIGTERM holds the coder past its 10 minute limit (measured: a 2 s timeout returned after 8 s). The usage line lists nine roles; ROLES has ten, including lead-judge.

1. In sh() add `killSignal: 'SIGKILL'` to the execFileSync options, with a one-line comment (a child that ignores SIGTERM would outlive the timeout).
2. Build USAGE's role list from `Object.keys(ROLES).join('|')` instead of the literal list. In the header comment on line 2, replace the literal role list with `<role from roles.mjs>`.
Files: tools/squad/run.mjs
