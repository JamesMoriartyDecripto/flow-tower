# 11 10: the last findings

Rules: English only; edit only the files named below; plain JavaScript; no new comment.
Read .github/workflows/npm.yml, .github/workflows/ci.yml, scripts/check-pack.js, bin/vite-config.js, tests/npm-name.test.ts, tests/check-release.test.ts.
Verify: `run typecheck`, `run test tests/check-release.test.ts`, `run test tests/check-pack.test.ts`, `run test tests/npm-name.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. .github/workflows/npm.yml, job `build`: `npm ci --ignore-scripts`, so an install script of a dependency cannot change the files that are packed. A test in tests/check-release.test.ts expects it.
2. .github/workflows/ci.yml, job `package`: the same three systems as the job `command`, with `fail-fast: false`.
3. scripts/check-pack.js: on Windows the installed command is `flow-tower.cmd` in the `.bin` folder.
4. Two comments explain our own code and go away: the one above `const allow` in bin/vite-config.js, the one above `installedName` in tests/npm-name.test.ts.

Files: .github/workflows/npm.yml, .github/workflows/ci.yml, scripts/check-pack.js, bin/vite-config.js, tests/npm-name.test.ts, tests/check-release.test.ts
