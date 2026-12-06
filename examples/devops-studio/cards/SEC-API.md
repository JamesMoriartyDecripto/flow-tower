# SEC-API · How do we keep our API (and any MCP server we expose) from being abused?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP26, DOP33, DOP10, DOP41, DOP27
- **Last checked**: 2026-12-04

## Short answer
Every route authenticates by default, and every handler checks that the caller may do this action (function
level) on this record (object level); tests prove it for a second user (DOP26). That covers the top of the
OWASP API Security Top 10 2023 (still the current API edition at 2026-12; the separate OWASP Top 10:2025 for
web apps puts broken access control first and adds software supply chain failures): API1 broken object level
authorization (BOLA), API2 broken authentication, API5 broken function level authorization. Bound what one caller can consume: a rate limit before the credential
check, an indexed credential lookup, body and page-size limits (DOP33, API4). Keep an OpenAPI spec in the repo
and test the routes against it (DOP10, API9). Browser clients use the app's session or OIDC tokens; machines use
API keys you can rotate and revoke. An MCP server is an API too: read-only scopes by default, a token on its HTTP
transport, every tool call audited (DOP41).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · deny by default, tested | Auth middleware on the router with an explicit public allow-list; per-object checks in the data access layer; tests with two users and two roles | every tier; DOP26 is a tier 0 blocker | 0 | developers | days |
| 2 · bounded consumption | Rate limits (per IP before auth, per account after), body, page-size and timeout limits, indexed credential lookup; spending caps on paid third-party calls | anything public; DOP33 from tier 1 | 0 (app middleware or edge rules of [TOPO-EDGE](TOPO-EDGE.md)) | developers | a day or two |
| 3 · spec as contract | OpenAPI 3.x in the repo, generated from code or written first; CI checks routes against it (Schemathesis, Dredd-style tests); old versions inventoried and retired | a public or partner API, a frontend team apart from the backend, tier 2 | 0 | developers | days |
| 4 · managed identity and keys | OIDC provider (Auth0, Entra ID, Cognito, Keycloak, Zitadel) for users; hashed, prefixed, scoped API keys with expiry; OAuth client credentials for partners; dynamic scan of staging (ZAP, DOP27) | B2B customers, partner integrations, SSO asked, tier 2-3 | 0-several hundred (per active user pricing; to verify) | someone owning identity | 1-3 weeks |
| 5 · API gateway and sender-constrained tokens | Gateway with per-client quotas and key management (cloud API gateway, Kong, Tyk), mTLS or DPoP-bound tokens, central authorization (OPA, Cedar, OpenFGA) | many services or partners, APIs that move money or health data | gateway fees plus people | platform and security team | weeks to months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | One missed check leaks every user's data; tests cost an afternoon |
| Tier 1 · first customers | 1 + 2; spec in the repo if anyone else calls the API | Bots find public APIs within days; limits stop the cheap attacks |
| Tier 2 · growth | 1-3, plus 4 for partners or SSO; ZAP against staging | Several teams change routes; the spec and tests catch drift |
| Tier 3 · enterprise | 1-4, 5 where a partner or the number of services asks | Logged access, separation of duties, sender-constrained tokens where a stolen token would move money |
| Personal or sensitive data | 1-2 at tier 0, with object checks tested per field (API3: no extra fields in responses) | Excessive data exposure is the usual leak |
| Service exposes an MCP server | 1-2 applied to tools, plus the MCP block below | An agent calls tools at machine speed with the user's rights |
| No ops people | 1-2 in code, 4 bought as a managed identity service | Do not run your own identity server without someone to patch it |

## Move up when
- **A second client or team calls the API** (mobile app, partner, separate frontend) → spec in the repo and
  contract tests (step 3).
- **Credential stuffing or scraping shows in logs** (login failures per IP, many 404s on sequential ids) → tighter
  limits at the edge and per account; move ids to random UUIDs.
- **A customer asks for SSO, SCIM or audit of API access** → managed OIDC provider (step 4).
- **More than ~5 services** (illustrative) repeat the same auth and quota code → gateway or shared library (step 5).
- **A partner requires sender-constrained tokens** (some open-banking profiles) → mTLS or DPoP (step 5).

## Do not adopt when
- **An API gateway as the first security step**: it does not know who owns record 42; object checks live in the
  app. Do step 1 first.
- **Your own OAuth server** for a two-person team: use the framework's session login, or a managed OIDC provider.
- **Long-lived JWTs that cannot be revoked** for users: short access tokens (minutes) plus refresh, or server
  sessions.
- **API keys as the only control for sensitive or high-value resources** (OWASP REST): pair them with scopes,
  limits and per-object checks.
- **Rate limiting only after the password hash check**: the slow hash is the attack's amplifier (DOP33).
- **Write tools in an MCP server enabled by default** for every token: start read-only, add write scopes per tool.

## Minimum good setup
**Deny by default (DOP26)**
```ts
// Router: everything authenticated unless listed here
const PUBLIC = new Set(['GET /livez', 'GET /readyz', 'GET /healthz', 'POST /auth/login', 'POST /auth/reset']);
app.addHook('onRequest', async (req, reply) => {
  if (PUBLIC.has(`${req.method} ${req.routeOptions.url}`)) return;
  req.user = await authenticate(req);          // 401 when missing or invalid
});
// Data access: the owner filter is part of the query, not an afterthought
const invoice = await db.invoice.findFirst({ where: { id, accountId: req.user.accountId } });
if (!invoice) return reply.code(404).send();   // 404, not 403: do not confirm the id exists
```
- Tests per route: no credentials → 401; user B reads, updates, deletes user A's object → 404 or 403; a normal
  user calls an admin function → 403; responses carry no fields the role should not see (API3). OWASP API1
  says to write these tests and block deploys that fail them.
- Random, unpredictable ids (UUIDv4/v7) reduce guessing; they do not replace the check.

**Abuse resistance (DOP33, API4)**
- Rate limit by IP before authentication, then per account or key after; stricter on login, reset, OTP, sign-up,
  search, exports, email-sending routes ([TOPO-EMAIL](TOPO-EMAIL.md)). Answer 429 with `Retry-After`.
- Key on the real client IP, read only from the hops you trust (Express `app.set('trust proxy', <hops or
  ranges>)`, Rails `config.action_dispatch.trusted_proxies`, Phoenix the `remote_ip` plug with its `proxies` list,
  Django and FastAPI a helper or middleware configured with the proxy count or ranges, uvicorn
  `--forwarded-allow-ips`): behind a proxy with no setting, every user shares the proxy's address; with
  `true` or the left-most `X-Forwarded-For`, any client picks its own.
- Keep the counters where every worker and instance sees them (Redis, the database, the edge): an in-memory
  limiter is per process, so four workers on two instances allow eight times the limit and lose it on restart.
- Count every attempt on email-sending routes (reset, invite, verify): a "skip successful requests" option
  lets anyone send unlimited mail.
- Turn limits on in every environment the public reaches, and test them; a limiter mounted only when
  `NODE_ENV=production` is untested and absent when the variable is unset.
- Credential lookup by an indexed unique field (key prefix or id), then one slow-hash or HMAC compare; never
  load many rows and hash-compare each.
- Body limits per route (1 MB default, larger only on upload routes; [DATA-FILES](DATA-FILES.md)), 413 above;
  maximum page size; query timeouts; spending caps on paid third-party APIs the API can trigger.

**Spec and contract (DOP10, API9)**
- `openapi.yaml` (OpenAPI 3.1 or 3.2) committed, or generated in CI and diffed. List every version and host that
  is live; retire old versions on a date.
- In CI against an ephemeral or staging instance ([CD-PIPELINE](CD-PIPELINE.md)):
```bash
st run ./openapi.yaml --url "$API_URL" --header "Authorization: Bearer $TEST_TOKEN" \
  --checks not_a_server_error,response_schema_conformance
```
- With the spec and staging in place, a ZAP API scan of staging (DOP27, needs DOP10 and DOP17).

**Keys and tokens**
- Users in browsers: server sessions (HttpOnly, Secure, SameSite cookies) or OIDC with authorization code + PKCE;
  no implicit grant (RFC 9700). Validate `iss`, `aud`, `exp` on every JWT, pin the algorithm, reject `alg: none`.
  Pin the verify side: `algorithms: ['RS256']` in passport-jwt or `jwt.verify`; `jwt.sign` takes the singular
  `algorithm`.
- Passwords: Argon2id (m=19 MiB, t=2, p=1 minimum); bcrypt only with cost 10 or more and a 72-byte input limit
  (OWASP Password Storage Cheat Sheet).
- Machine clients: API keys generated by you, shown once, stored as a hash, with a visible prefix
  (`ex_live_...`) so secret scanners and support can recognise them, a scope, an owner, an expiry and a
  last-used date. Two active keys per client allow rotation without downtime; revoke on leak
  ([SEC-SECRETS](SEC-SECRETS.md)).
- Partners: OAuth client credentials with audience-restricted, short-lived tokens; rotate client secrets on a
  schedule.

**MCP servers the service exposes (DOP41)**, per the MCP specification 2026-07-28:
- HTTP transport: the server is an OAuth 2.1 resource server; it MUST publish Protected Resource Metadata (RFC
  9728), validate that tokens were issued for it (audience, RFC 8707) and MUST NOT accept or pass through other
  tokens. Invalid or expired tokens get 401, missing scopes 403 with `insufficient_scope`.
- stdio transport: no OAuth; credentials come from the environment; local HTTP servers need a token or a Unix socket.
- Least privilege: `scopes_supported` lists the minimal read scopes; write tools need their own scopes obtained by
  step-up; no `*` or `admin` omnibus scope.
- Tools MUST validate inputs, enforce access control, rate-limit calls and sanitize outputs. Clients treat tool
  annotations (read-only, destructive) as untrusted, so the server enforces them itself.
- Write tools (send, pay, delete, deploy) are the risk: an injected prompt can make an agent call them with the
  user's rights. Keep them off by default, require a confirmation step or a human in the loop, make them
  idempotent and reversible where possible.
- Audit every tool call: user, client id, tool, arguments (redacted), result status, request id ([OBS-LOGS](OBS-LOGS.md)).
- State handles (cart, workflow ids) are names, not credentials: check the caller owns them on every call.

## Automate
- Authorization tests in the normal test suite (DOP07); a lint or test that every route is either authenticated
  or on the public list.
- Contract tests on every pull request; ZAP API scan nightly against staging from tier 2.
- Alerts (DOP36): 401/403 rate per client, 429 spikes, logins failing per IP, keys unused for 90 days
  (illustrative) for clean-up, MCP write-tool calls per hour.
- Leave manual: granting write scopes to an MCP client, partner onboarding, key revocation after a leak (runbook).

## Where to look
- **In the repo**: `openapi.{yaml,yml,json}`, `swagger.*`, `**/openapi/**`, `@nestjs/swagger`, `fastify-swagger`,
  `drf-spectacular`, `springdoc`; auth middleware (`passport`, `@fastify/jwt`, `jose`, `express-jwt`,
  `next-auth`/`@auth/*`, `django.contrib.auth`, `devise`, `spring-security`), `authorize`/`can`/`policy`/`@Roles`
  decorators, `casl`, `oso`, `openfga`, `cedar`; route files with no auth hook; rate limiters (`express-rate-limit`,
  `@fastify/rate-limit`, `rate-limiter-flexible`, `django-ratelimit`, `slowapi`, `fastapi-limiter`, `flask-limiter`, `rack-attack`, `bucket4j`,
  Laravel `RateLimiter`, Go `x/time/rate` or `httprate`); body limits
  (`express.json({ limit`, `bodyLimit`, `client_max_body_size`); API key tables (`api_keys`, `key_hash`, `prefix`);
  MCP: `@modelcontextprotocol/sdk`, `mcp` (Python SDK), `FastMCP`, `.well-known/oauth-protected-resource`,
  `registerTool`/`server.tool(`/`@mcp.tool`; `schemathesis`/`st run`, `zap-api-scan`, `dredd` in CI.
- **Outside the repo** (read-only): `curl -s -o /dev/null -w '%{http_code}' https://api.example.com/v1/users/1`
  without credentials (expect 401); the same with user B's token on user A's object in staging (expect 404/403);
  `curl -s https://api.example.com/.well-known/oauth-protected-resource` for an MCP server; gateway or edge
  rate-limit rules; identity provider token lifetime settings.

## Operate it
- **Data of one customer seen by another (BOLA)**: disable the route or add the filter, find affected records
  from access logs by request id, then the personal-data steps of [INC-RESPONSE](INC-RESPONSE.md); add the
  missing test.
- **Credential stuffing**: login failures spike from many IPs; tighten limits, add a challenge on login, force
  reset for accounts that logged in from the attack's sources.
- **429s for real customers**: limit too low or keyed on a shared IP (trusted-proxy issue in [TOPO-EDGE](TOPO-EDGE.md)); key per account after auth.
- **API key leaked** (secret scanning alert, abuse on one key): revoke, issue a new one to the owner, review
  calls made with it.
- **Spec drift breaks a client**: the contract test should have failed; make it a required check (DOP06).
- **MCP agent did something destructive**: revoke the client's token or write scope, restore from the audit log
  and backups, add a confirmation step for that tool.

## Cost levers
- Steps 1-3 cost developer time only; they prevent the most expensive incident class.
- Managed identity bills per monthly active user on most providers (to verify per provider); B2B SSO features
  are often a higher tier.
- Rate limits and caps on paid third-party calls (SMS, email, AI models) prevent bill-shock attacks (API4).
- A gateway is a fixed cost plus per-request fees on clouds; adopt it for many services, not for one.

## Sources
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · OWASP · Argon2id minimum parameters, bcrypt work factor 10 or more, 72-byte limit (read 2026-12-05)
- [passport-jwt](https://github.com/mikenicholson/passport-jwt) · passport-jwt README · `algorithms` option, `jsonWebTokenOptions` (read 2026-12-05)
- [node-jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) · Auth0 README · `jwt.sign` `algorithm`, `jwt.verify` `algorithms` and key-type defaults (read 2026-12-05)
- [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10) · OWASP · API1-API10 list (read 2026-12-04)
- [OWASP API Security Project](https://owasp.org/www-project-api-security/) · OWASP · "Latest Version 2023", no newer edition (read 2026-12-05)
- [OWASP Top 10:2025](https://top10.owasp.org/2025/) · OWASP · web app list, A01 broken access control, A03 software supply chain failures (read 2026-12-05)
- [API1:2023 Broken Object Level Authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization) · OWASP · per-object checks, random ids, tests that block deploys (read 2026-12-04)
- [API4:2023 Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption) · OWASP · rate, body and spending limits (read 2026-12-04)
- [REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) · OWASP · API keys, 401/403/429, JWT iss/aud/exp and alg none, 413 (read 2026-12-04)
- [RFC 9700: Best Current Practice for OAuth 2.0 Security](https://datatracker.ietf.org/doc/rfc9700/) · IETF · no implicit grant, PKCE, sender-constrained and audience-restricted tokens (read 2026-12-04)
- [MCP Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) · Model Context Protocol · 2026-07-28: OAuth 2.1, RFC 9728, RFC 8707 audience, no token passthrough, stdio from environment (read 2026-12-04)
- [MCP Security Best Practices](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices) · Model Context Protocol · confused deputy, token passthrough, scope minimization, state handles (read 2026-12-04)
- [MCP Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) · Model Context Protocol · human in the loop, untrusted annotations, server MUSTs (read 2026-12-04)
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html) · OpenAPI Initiative · latest 3.2.1, 2026-09-10 (read 2026-12-04)
- [Schemathesis](https://schemathesis.readthedocs.io/en/stable/) · Schemathesis · property-based tests from OpenAPI 2.0-3.2 and GraphQL (read 2026-12-04)
- [Schemathesis CLI](https://schemathesis.readthedocs.io/en/stable/reference/cli/) · Schemathesis · `st run`, `--url`, `--header`, `--checks` (read 2026-12-04)
