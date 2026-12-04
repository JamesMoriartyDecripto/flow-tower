# TOPO-EDGE · What sits between the internet and our app?

- **Area**: topology
- **Owner**: runtime
- **Related checks**: DOP42, DOP33, DOP16, DOP29
- **Last checked**: 2026-12-04

## Short answer
Put one reverse proxy in front of the app, configured in the repo (DOP42): it terminates TLS with
automatically renewed certificates, redirects HTTP to HTTPS, bounds request bodies and timeouts, rate-limits
login and other expensive routes, and passes the real client IP from a trusted list only. Caddy does
certificates by itself; nginx or Traefik work as well; on a PaaS or a cloud load balancer the platform plays
this role. Add a CDN/proxy service (Cloudflare, CloudFront, Fastly, Azure Front Door, Cloud CDN) when you
serve static assets to a wide audience, need DDoS absorption beyond your host's link, or want a managed WAF.
Plan for shorter certificate lifetimes: renewal must be automatic and monitored.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · platform edge | PaaS or serverless platform terminates TLS and routes (Render, Fly.io, Vercel, Cloud Run, App Runner, Azure Container Apps); you set domains, limits in the app | tier 0-1 on a PaaS | included | none | hours |
| 2 · reverse proxy on the host | Caddy (automatic HTTPS), nginx + certbot/acme.sh, or Traefik in front of the app on the same VM; app listens on localhost | tier 0-2 on VMs | 0 | basic Linux | a day |
| 3 · managed DNS/CDN proxy in front | Cloudflare (Free/Pro), CloudFront + Shield Standard, Fastly, Bunny, Azure Front Door: caching of static assets, L3-L7 DDoS absorption, basic WAF and rate rules; origin accepts only the proxy (tunnel, mTLS or IP allow-list) | public audience, attacks seen or expected, global users | 0-250 | same, plus DNS and cache rules | days |
| 4 · cloud load balancer + WAF | ALB/NLB, Google Cloud Load Balancing, Azure Application Gateway or a Hetzner/DO load balancer with health checks over 2+ instances; managed WAF rule sets (AWS WAF, Cloud Armor, Cloudflare managed rules) | `99.9%` with several instances (TOPO-SERVERS step 3), PCI DSS scope, tier 2-3 | 10-500+ | IaC, someone who tunes WAF false positives | 1-2 weeks |
| 5 · enterprise edge | Bot management, API gateway with per-client quotas, DDoS response team (AWS Shield Advanced, Cloudflare Enterprise), multi-region traffic steering | tier 3, targeted attacks, contractual DDoS response | 1k+ (quotes; to verify) | security and platform team | weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 or 2 | HTTPS from day one costs nothing; Caddy or the platform handles certificates |
| Tier 1 · first customers | 2, plus 3 on the free plan when the site is public | Body limits and login rate limits stop the cheap attacks; a free proxy absorbs floods your VM link cannot |
| Tier 2 · growth | 4 (or 3 + 2 per host) | Several instances need a health-checked balancer; managed rules reduce noise |
| Tier 3 · enterprise or regulated | 4 + 5 as the threat model asks | Defence in depth, audited config, logged edge decisions |
| PCI DSS in scope | 4 with a WAF in front of public web apps | PCI DSS v4 expects an automated technical solution in front of public-facing web apps (requirement 6.4.2: to verify against the standard's text) |
| Personal or sensitive data through a third-party proxy | 3 only with a data processing agreement and region settings reviewed | A TLS-terminating CDN sees the plaintext |
| API only, no browser | 2 or 4; CDN caching rarely helps | Value is rate limiting and DDoS absorption, not caching (CDNs do not cache JSON by default) |

## Move up when
- **Cost or load from bots**: more than a few percent of requests are abusive, or credential-stuffing shows in
  login failures → rate rules at the edge (step 3), then managed WAF rules (step 4).
- **A flood saturates the host** (bandwidth or connections, not CPU) → step 3: absorption has to happen
  upstream of your link.
- **Static assets dominate bandwidth** or users are far from the region (p95 TTFB over ~300 ms for
  assets, illustrative) → CDN caching of assets (step 3).
- **Two or more app instances** → a load balancer with health checks (step 4), or the proxy with several
  upstreams.
- **A customer, auditor or PCI scope asks for a WAF** → step 4.
- **Targeted attacks continue after step 4**, or the contract requires a DDoS response team → step 5.

## Do not adopt when
- **Trusting `X-Forwarded-For` from anywhere**: any client can send the header; rate limits and audit logs
  keyed on it become useless. Trust only the proxy's own addresses (see below).
- **A CDN in front but the origin still open**: attackers bypass the proxy by IP. Lock the origin first
  (tunnel, firewall allow-list, authenticated origin pulls).
- **Caching dynamic or personal responses** without `Cache-Control` rules: one user's page served to another.
- **HSTS preload on a domain with HTTP-only subdomains**: they become unreachable, and removal is slow.
- **A WAF in block mode on day one**: start in log/count mode for a week, review false positives, then block.
- **Manual certificates**: Let's Encrypt advises against manual renewal; lifetimes are shrinking.

## Minimum good setup
**DNS**
- Registrar and DNS account with 2FA and a recovery contact; DNS in code (Terraform/OpenTofu provider,
  OctoDNS, DNSControl) from tier 2.
- A CAA record naming your CA(s), e.g. `example.org. CAA 0 issue "letsencrypt.org"`.
- Low TTL (minutes) on records you may fail over; longer elsewhere.

**TLS and renewal**
- Automatic issuance and renewal (Caddy, certbot, acme.sh, cert-manager, the platform), ACME Renewal
  Information (ARI) where the client supports it, otherwise renew at about two thirds of the lifetime.
- Let's Encrypt timeline: the default `classic` profile goes to 64-day certificates on 2027-02-10 and to
  45 days on 2028-02-16 (authorization reuse drops to 10 days, then 7 hours). Fixed 60-day renewal jobs
  will break.
- Alert on certificate expiry from outside (uptime monitor with TLS check) at 14 days.
- Test against the Let's Encrypt staging environment; production limits include 50 certificates per
  registered domain per 7 days and 5 duplicates per 7 days.
- Several proxies sharing certificates: shared storage (Caddy clusters through shared storage), or issue at
  the load balancer.
- HSTS once every subdomain serves HTTPS: `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
  Preload only after that has run cleanly.

**Reverse proxy (Caddy example, `deploy/Caddyfile`)**
```caddyfile
{
	servers {
		# only these hops may set the client IP; default trusts none
		trusted_proxies static private_ranges  # or your load balancer range, e.g. 192.0.2.0/24
		trusted_proxies_strict
	}
}
api.example.com {
	request_body {
		max_size 1MB          # 413 above this; raise per upload route only
	}
	reverse_proxy 127.0.0.1:3000 {
		health_uri /healthz
	}
}
```
Caddy ignores incoming `X-Forwarded-For` from untrusted clients by default. Rate limiting in Caddy needs the
third-party `caddy-ratelimit` module (not in the standard build): use it, the app, or the edge service.

**nginx equivalent (key lines)**
```nginx
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;   # illustrative rate
limit_req_status 429;                                          # default is 503
client_max_body_size 1m;                                       # the default; 413 above
set_real_ip_from 192.0.2.0/24;                                 # your load balancer range only (example)
real_ip_header X-Forwarded-For;
real_ip_recursive on;
location /api/login { limit_req zone=login burst=10 nodelay; proxy_pass http://127.0.0.1:3000; }
```
nginx `client_body_timeout` and `client_header_timeout` default to 60 s; lower them for an API. Traefik:
`forwardedHeaders.trustedIPs` on the entry point, never `insecure: true` in production; `readTimeout`
defaults to 60 s.

**Real client IP behind a provider**
- Cloudflare: read `CF-Connecting-IP` (one address) and trust it only from Cloudflare's published ranges or
  through a tunnel. AWS ALB: appends the client IP to `X-Forwarded-For` by default (`append` mode); take the
  right-most address not in your own ranges.
- The app framework must trust exactly the same hops (Express `trust proxy`, Rails
  `config.action_dispatch.trusted_proxies`, Fastify `trustProxy`; to verify per framework version).

**Limits (with DOP33)**
- Body size per route, header and body read timeouts, upstream timeouts shorter than the client's.
- Rate limit before credential checks; stricter on login, password reset, OTP, signup, search, exports.
- Spending caps or billing alerts on third-party APIs the edge can trigger (OWASP API4).

**DDoS and WAF**
- Shield Standard on AWS and Cloudflare's unmetered L3-L7 DDoS protection (Free plan included) cost nothing
  extra; use them. Cloudflare Free has one rate-limiting rule (per IP, 10 s period) and the Free managed
  ruleset; the Cloudflare Managed Ruleset and OWASP Core Ruleset need a paid plan.
- Hide the origin: Cloudflare Tunnel (outbound-only `cloudflared`, no inbound ports) or a firewall that
  only admits the proxy's ranges.

## Automate
- Certificate issuance and renewal, expiry alerts, DNS records from code, proxy config deployed with the
  app (DOP42), refresh of trusted provider IP ranges.
- Leave manual: switching a WAF rule from count to block, HSTS preload submission, DNS registrar changes.

## Where to look
- **In the repo**: `Caddyfile`, `**/nginx*.conf`, `nginx/`, `conf.d/*.conf`, `traefik.yml`/`traefik.toml`,
  Docker labels `traefik.http.*`, `haproxy.cfg`, Kubernetes `Ingress`, `Gateway`/`HTTPRoute`, cert-manager
  `Certificate`/`ClusterIssuer`; `*.tf` with `aws_lb_listener`, `aws_wafv2_web_acl`, `aws_cloudfront_distribution`,
  `cloudflare_record`/`cloudflare_dns_record`, `cloudflare_ruleset`, `google_compute_security_policy`;
  `wrangler.toml`; `vercel.json`, `netlify.toml`, `_headers`; app settings `trust proxy`, `TRUSTED_PROXIES`,
  `bodyParser`/`express.json({ limit })`, rate-limit middleware (`express-rate-limit`, `@fastify/rate-limit`,
  `django-ratelimit`, `rack-attack`).
- **Outside the repo** (read-only): `dig +short CAA example.org`, `dig +short A example.org`, `dig NS`;
  `curl -sI https://example.org` (HSTS, server headers); `openssl s_client -connect example.org:443
  -servername example.org </dev/null | openssl x509 -noout -dates -issuer`; `testssl.sh example.org`;
  `curl -s -o /dev/null -w '%{http_code}' -X POST --data-binary @2mb.bin` against a test endpoint in staging
  for the body limit; certificate transparency search (crt.sh); `aws elbv2 describe-load-balancer-attributes`,
  `aws wafv2 list-web-acls`; Cloudflare dashboard or API read tokens.

## Operate it
- **Certificate expired or renewal failing**: browsers block, and with HSTS users cannot click through.
  Check port 80/DNS reachability for the ACME challenge, rate limits, CAA; renew by hand once, then fix the
  automation.
- **All clients share one IP in logs or rate limits**: trusted-proxy config missing; everyone gets
  rate-limited together. Fix the trust list.
- **Legitimate users blocked (429/403)**: a rate or WAF rule too strict; switch the rule to log, widen,
  re-enable.
- **413 on uploads**: body limit lower at one hop (CDN, balancer, proxy, app); align limits per route.
- **Layer 7 flood**: enable the provider's attack mode or a challenge for the targeted path, add a rate
  rule, cache what can be cached.
- **Origin attacked directly**: origin IP leaked (old DNS, mail headers); rotate the IP and lock the origin.
- **DNS outage or hijack**: registrar lock, 2FA, second DNS provider only at tier 3.

## Cost levers
- Steps 1-2 cost nothing extra; the free tier of a DNS/CDN proxy covers most small sites.
- CDN caching of assets cuts origin egress, usually the largest edge line on clouds.
- Managed WAFs bill per rule set and per request on several clouds (to verify per provider); start with
  managed rules only on the public web routes.
- A load balancer per environment adds up: share one per environment with host-based routing.
- Shield Advanced and enterprise edge plans are quoted contracts; buy only for a contract term or a
  demonstrated targeted attack.

## Sources
- [From 90 to 45 days](https://letsencrypt.org/2025/12/02/from-90-to-45/) · Let's Encrypt · lifetime and authorization-reuse timeline, ARI, renew at two thirds, monitor (read 2026-12-04)
- [Rate limits](https://letsencrypt.org/docs/rate-limits/) · Let's Encrypt · per-domain, duplicate and failed-validation limits, staging (read 2026-12-04)
- [Certificate Authority Authorization (CAA)](https://letsencrypt.org/docs/caa/) · Let's Encrypt · CAA syntax, accounturi, validationmethods (read 2026-12-04)
- [Automatic HTTPS](https://caddyserver.com/docs/automatic-https) · Caddy · requirements, renewal retries, issuer fallback, shared storage (read 2026-12-04)
- [Global options: trusted_proxies](https://caddyserver.com/docs/caddyfile/options#trusted-proxies) · Caddy · no proxy trusted by default, strict parsing (read 2026-12-04)
- [reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · Caddy · health checks, ignores untrusted X-Forwarded-For (read 2026-12-04)
- [request_body](https://caddyserver.com/docs/caddyfile/directives/request_body) · Caddy · max_size and 413 (read 2026-12-04)
- [caddy-ratelimit](https://github.com/mholt/caddy-ratelimit) · module repository (not official Caddy) · rate limiting needs a plugin (read 2026-12-04)
- [ngx_http_limit_req_module](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) · nginx · limit_req syntax, default 503, zone memory (read 2026-12-04)
- [ngx_http_realip_module](https://nginx.org/en/docs/http/ngx_http_realip_module.html) · nginx · trusted addresses, recursive mode (read 2026-12-04)
- [ngx_http_core_module](https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size) · nginx · 1m body default, 60 s timeouts (read 2026-12-04)
- [EntryPoints](https://doc.traefik.io/traefik/reference/install-configuration/entrypoints/) · Traefik · forwardedHeaders.trustedIPs, insecure, readTimeout 60 s (read 2026-12-04)
- [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/) · Cloudflare · CF-Connecting-IP, X-Forwarded-For behaviour (read 2026-12-04)
- [DDoS Protection](https://developers.cloudflare.com/ddos-protection/) · Cloudflare · unmetered L3-L7 protection on Free (read 2026-12-04)
- [Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/) · Cloudflare · Free plan: 1 rule, IP, 10 s (read 2026-12-04)
- [Managed rules](https://developers.cloudflare.com/waf/managed-rules/) · Cloudflare · Free managed ruleset vs paid rulesets (read 2026-12-04)
- [Default cache behavior](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) · Cloudflare · HTML/JSON not cached by default, Set-Cookie and private skip cache (read 2026-12-04)
- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) · Cloudflare · outbound-only connector, origin hidden (read 2026-12-04)
- [HTTP headers and Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html) · AWS · X-Forwarded-For append/preserve/remove, default append (read 2026-12-04)
- [AWS Shield Standard overview](https://docs.aws.amazon.com/waf/latest/developerguide/ddos-standard-summary.html) · AWS · L3/L4 protection at no additional charge (read 2026-12-04)
- [Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security) · MDN · HSTS values, preload requirements and risks (read 2026-12-04)
- [API4:2023 Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption) · OWASP · body limits, rate limits, spending limits (read 2026-12-04)
