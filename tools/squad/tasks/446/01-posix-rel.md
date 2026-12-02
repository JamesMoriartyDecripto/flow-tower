# 446-01: repo-relative paths use / on every OS

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-guard.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read tools/squad/guard.mjs, tools/squad/run.mjs (inRepo, lines 170-176; WRITABLE and SECRET, lines 166-168), tools/squad/pack.mjs (inRepo, lines 40-47), tools/squad/gate.mjs (readInRepo, lines 164-180).

Why: on Windows path.relative returns backslashes, so `scripts\x\y.py` never matches WRITABLE (built with /) and every coder write is refused, and the SECRET pattern (written with /) misses a nested secret path such as `a\.env`. Four places build a repo-relative path with path.relative.

1. In tools/squad/guard.mjs add and export `relPosix(from, to, p = path)` (import the default node:path module as path): `p.relative(from, to).split(p.sep).join('/')`. Comment why: the write folders and secret patterns are written with /. Use it in realRelIfAllowed in place of relative (keep the isAbsolute check, through p.isAbsolute).
2. Use relPosix in place of relative for `rel` in run.mjs inRepo, pack.mjs inRepo and gate.mjs readInRepo. Remove imports of relative that become unused.
Your earlier run already wrote this work: keep it, and fix only the typecheck error TS7016 in tests/squad-guard.test.ts by putting `// @ts-expect-error plain .mjs without declarations` on the line above the guard.mjs import, as tests/squad-runner-core.test.ts does.
New file tests/squad-guard.test.ts: relPosix('C:\\repo', 'C:\\repo\\scripts\\x\\y.py', path.win32) is 'scripts/x/y.py'; relPosix('C:\\repo', 'C:\\other\\a', path.win32) starts with '..'; relPosix('/repo', '/repo/src/a.ts') is 'src/a.ts' on posix.
Files: tools/squad/guard.mjs, tools/squad/run.mjs, tools/squad/pack.mjs, tools/squad/gate.mjs, tests/squad-guard.test.ts
