# 11 13: the page check explains itself, and Windows

Rules: English only; edit only the files named below; plain JavaScript in scripts, TypeScript strict in src and tests; no new comment.
Read scripts/check-pack.js, src/server/viewer-assets.ts, tests/installed-server.test.ts.
Verify: `run typecheck`, `run test tests/check-pack.test.ts`, `run test tests/installed-server.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): on Windows in CI the page has no canvas after 60 s and the check does not say why; then removing the temporary folder fails, because the server is still running.

1. scripts/check-pack.js `browseApp`: when a wait fails, the error has, after its first line, the problems collected so far, the console messages of type error, whether the page can create a `webgl2` context, and the first 300 characters of `document.body.innerText`.
2. scripts/check-pack.js `withServer`: the server's output is kept (stdout and stderr, last 2000 characters) and added to an error thrown while it runs. Start the server without a shell on every system: `process.execPath` with `<install folder>/node_modules/flow-tower/bin/flow-tower.js`; the installed command is already tried by the other checks. So `server.kill()` ends the server itself; wait for its `exit` before returning.
3. scripts/check-pack.js: on Windows the temporary folder can come as a short name (`RUNNER~1`), which Vite resolves to the long one: use `realpathSync.native` of the created folder as `tmp`. It is removed with `maxRetries: 10, retryDelay: 200`.
4. src/server/viewer-assets.ts: in the cache folder's `deps/` a remote viewer may load only `.js`, `.css` and `.map` files: `_metadata.json` there lists paths of the machine. Test it in installed-server.

Files: scripts/check-pack.js, src/server/viewer-assets.ts, tests/installed-server.test.ts
