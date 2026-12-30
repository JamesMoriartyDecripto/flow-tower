# 11 09: in a checkout the cache folder is not opened to viewers

Rules: English only; edit only the files named below; plain JavaScript in bin, TypeScript strict in tests; no new comment except a one-line doc comment on an exported function.
Read bin/flow-tower.js lines 1-30 and 400-425, bin/vite-config.js, tests/installed-server.test.ts.
Verify: `run typecheck`, `run test tests/installed-server.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): point 5 of step 08 was not done: `isInstalled` is imported in bin/flow-tower.js and never used, and the cache folder still goes into FLOW_TOWER_INSTALLED_ASSETS in a checkout, so `/@fs/<checkout>/node_modules/.vite/…/deps/` is open to a remote viewer where it was refused before.

1. bin/vite-config.js: export `viewerAssets(pkgRoot, cacheDir)`: `{ assets, cacheDir }` for an installed copy, `{ assets: [] }` for a checkout. bin/flow-tower.js writes its JSON in FLOW_TOWER_INSTALLED_ASSETS and no longer imports `isInstalled` or `installedAssets`.
2. tests/installed-server.test.ts: `viewerAssets` for the fake installed copy and for a checkout; and, with the checkout's value read back through `installedFromEnv`, `isViewerRequest` refuses `/@fs/<checkout>/node_modules/.vite/port-5317/deps/react.js`.

Files: bin/vite-config.js, bin/vite-config.d.ts (optional), bin/flow-tower.js, tests/installed-server.test.ts
