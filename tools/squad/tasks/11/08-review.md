# 11 08: the findings of the reviews

Rules: English only; edit only the files named below; plain JavaScript in bin and scripts, TypeScript strict in src and tests; no new comment.
Read .github/workflows/npm.yml, scripts/check-pack.js, scripts/check-release.js, bin/vite-config.js, bin/flow-tower.js lines 165-175 and 400-420, src/server/hub.ts lines 1-65, src/server/viewer-assets.ts, tests/check-release.test.ts, tests/installed-server.test.ts.
Verify: `run typecheck`, `run test tests/check-release.test.ts`, `run test tests/check-pack.test.ts`, `run test tests/installed-server.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

1. .github/workflows/npm.yml: code from a dependency must never run in the job that can publish. Two jobs, and `permissions: contents: read` for the workflow:
   - `build` (not for a prerelease, 15 minutes): checkout of the tag with `fetch-depth: 0`; setup-node as today; a step that fails unless the tagged commit is on main (`git merge-base --is-ancestor HEAD origin/main`); `npm ci`; the release check with the tag through `env`; `node scripts/check-pack.js --out package`; upload of `package/*.tgz` as the artifact `package` with `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2` and `if-no-files-found: error`.
   - `publish` (`needs: build`, the environment `npm`, 5 minutes, permissions `id-token: write` and nothing else): setup-node as today; `actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2` with name `package` and path `package`; `npm install -g --ignore-scripts npm@11.21.3`; `npm stage publish ./package/*.tgz --access public --ignore-scripts`. No checkout, no `npm ci`, no script of the repository.
   The concurrency group stays, for the whole workflow.
2. scripts/check-pack.js: `--out <folder>` copies the tarball it has just tried into that folder (created when missing), only when every check passed. So the file that is published is the file that was tried.
3. scripts/check-pack.js on Windows: `run` and `spawn` with a shell do not quote, and the folders have spaces. With a shell, wrap in double quotes the command and each argument that has a space.
4. bin/vite-config.js `installedAssets`: a package that cannot be resolved is left out of the list, instead of stopping the server: the page then lacks that font.
5. bin/flow-tower.js: the cache folder goes into FLOW_TOWER_INSTALLED_ASSETS only for an installed copy (`isInstalled`); in a checkout the viewer reaches the same files under /node_modules/.vite, so `/@fs/` stays refused there. The comment above the installed skill's path says the package is not on npm: make it say that the absolute path works without `flow-tower` on PATH.
6. src/server/hub.ts: the comment at the top says `/@fs` is refused outright. Now: voice is refused outright, and `/@fs` is judged by viewer-assets.ts, which allows only the style sheets, fonts and Vite cache of an installed copy. Keep the comment above `SENSITIVE` as two lines of normal length.
7. tests: npm.yml has `id-token: write` only in `publish`; that job has no `npm ci`, no checkout and no `node scripts`; `build` checks main and has no `id-token`. The other rules of the test stay and look at both jobs. In installed-server: an asset package that is missing is left out.

Files: .github/workflows/npm.yml, scripts/check-pack.js, bin/vite-config.js, bin/flow-tower.js, src/server/hub.ts, tests/check-release.test.ts, tests/check-pack.test.ts (optional), tests/installed-server.test.ts
