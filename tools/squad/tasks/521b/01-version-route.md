# 521b-01: the version route makes the same cross-site check as the others

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; append new cases, never change existing ones.
Read src/server/plugin.ts (the '/api/version' route and `send`), src/server/guard.ts, tests/site-guard.test.ts.
Verify: `run typecheck` and `run test` on tests/site-guard.test.ts and tests/server-guards.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#521): siteGuard leaves /api to the routes because each checks for itself, but GET /api/version does not.

1. plugin.ts, '/api/version': first line `if (crossSite(req)) return send(res, 403, { error: 'cross-site requests are refused' });`, as '/api/workspace' does.
2. guard.ts: remove the doc comments of the private constants SELF_CHECKED and APP_PAGE; rename them SELF_CHECKED_ROUTES and APP_PAGE so the names say it. Behaviour unchanged.
3. Append to the real-server test in tests/site-guard.test.ts: `/api/version` with `Sec-Fetch-Site: cross-site` answers 403, and without the header 200.

Skills: tests

Files: src/server/plugin.ts, src/server/guard.ts, tests/site-guard.test.ts
