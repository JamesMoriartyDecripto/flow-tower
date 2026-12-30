# 11 11: a remote viewer sees the page of an installed hub

Rules: English only; edit only the files named below; plain JavaScript in bin and scripts, TypeScript strict in src and tests; no new comment except a one-line doc comment on an exported function.
Read bin/vite-config.js, bin/vite-config.d.ts, src/server/viewer-assets.ts, tests/installed-server.test.ts, tests/hub-viewer-assets.test.ts lines 15-40, scripts/check-pack.js.
Verify: `run typecheck`, `run test tests/installed-server.test.ts`, `run test tests/hub-viewer-assets.test.ts`, `run test tests/check-pack.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): measured on a hub started from the installed package, visited with a listed viewer's headers: the page stays empty. Vite's client imports `/@fs/<node_modules>/vite/dist/client/env.mjs`, and the guard answers 403. In a checkout the same folder is allowed as `/node_modules/vite/dist/client/`.

1. `viewerAssets` in bin/vite-config.js gives also `viteClient`: the folder `dist/client` of the Vite that this copy uses, only for an installed copy. `serveConfig` uses the same function to find it.
2. src/server/viewer-assets.ts: a viewer may load a `.mjs` file directly in that folder through `/@fs/`, with the same rules on path and query as the rest. Nothing else of Vite's package. `installedFromEnv` accepts the new field only as a string.
3. scripts/check-pack.js: one more check, `a remote viewer of an installed hub sees the page`. Start the server with `--hub`, FLOW_TOWER_TOKEN set to a value made up in the script, and a user folder of its own whose config.json is `{"viewers":["viewer@example.org"]}`. Open the page with the headers `tailscale-user-login: viewer@example.org` and `x-forwarded-for: 192.0.2.1` on every request, wait for the canvas and a loaded font, and fail on an answer of 400 or more. Then `/@fs/` followed by the path of that config.json, with the same headers, must answer 403. Share the code with `openApp` instead of copying it.
4. Tests in installed-server: `env.mjs` and `client.mjs` of that folder pass; `vite/package.json`, `vite/dist/node/cli.js`, `dist/client/x.css`, a folder below `client/`, and the same file for a checkout stay refused.

Files: bin/vite-config.js, bin/vite-config.d.ts, src/server/viewer-assets.ts, scripts/check-pack.js, tests/installed-server.test.ts
