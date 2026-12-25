# 521-01: pages of other sites cannot load the server's modules or files

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; append new cases, never change existing ones.
Read src/server/guard.ts (crossSite), src/server/plugin.ts (configureServer: hubGuard, then the /api routes), src/server/hub.ts (normalizePath, deny), tests/server-guards.test.ts.
Verify: `run typecheck` and `run test` on tests/server-guards.test.ts and tests/site-guard.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#521): the API routes refuse cross-site requests, but everything Vite serves (modules, files) has no such check. Defence in depth for the dev server.

1. guard.ts: export `siteGuard()`, a connect middleware `(req, res, next)`. It calls next() when crossSite(req) is false; when the path is `/api`, `/v1` or below them (those routes check for themselves); and when the method is GET or HEAD, `Sec-Fetch-Mode` is `navigate` and the path is exactly `/` or `/index.html` (any query). Anything else gets 403, `Content-Type: application/json`, `Cache-Control: no-store` and `{ "error": "cross-site requests are refused" }`.
   The path is the pathname of `new URL(req.url ?? '/', 'http://local')`. A url that does not parse is refused when cross-site. `/apix` and `/v1x` are not API paths.
2. plugin.ts: `server.middlewares.use(siteGuard())` right after the hubGuard line and before every route, with or without hub mode.

New tests/site-guard.test.ts. Unit cases on a fake req/res: no Sec-Fetch headers passes any path; same-origin passes `/@vite/client`; cross-site is refused on `/@id/x`, `/@fs/etc/hosts`, `/src/app/main.tsx`, `/index.html` with mode `no-cors`, `/` with POST, and `/apix`; same-site (another localhost port) is refused too; a cross-site navigation to `/`, `/?view=map` and `/index.html` passes; a cross-site navigation to `/@id/x` is refused; `/api/events` and `/v1/logs` are passed on. One test on a real server started as the other serve tests do (explicit { timeout }, port 0 or a free port, FLOW_TOWER_HOME on an empty temp folder, closed at the end): `/@vite/client` with `Sec-Fetch-Site: cross-site` answers 403 and without the header 200.

Skills: tests

Files: src/server/guard.ts, src/server/plugin.ts, tests/site-guard.test.ts+
