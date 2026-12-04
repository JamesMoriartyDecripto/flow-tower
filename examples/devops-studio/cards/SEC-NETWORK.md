# SEC-NETWORK · What is reachable from the internet, and how do we reach the rest?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP11, DOP21, DOP33, DOP42
- **Last checked**: 2026-12-04

## Short answer

Only the edge listens on the internet: ports 80 and 443 on the load balancer, reverse proxy or PaaS. The
database, caches, queues, admin panels and SSH are never public. For one server (if [RUN-WHERE](RUN-WHERE.md) chose a VM) that means a provider
firewall (free on most VPS clouds) allowing 80/443 only, services bound to localhost or a private network,
and SSH reached through a zero-trust tool or a session manager instead of an open port 22. Add a WAF when you
see real attack traffic or a frame asks for one, and egress control when the data is sensitive or regulated.

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · default deny inbound | provider firewall or security group: inbound 80/443 only (on a VM, SSH 22 only from a tunnel, VPN or admin IPs; any host serving TLS opens both 80 and 443); app, database and cache bound to `127.0.0.1` or the private network; managed database with public access off | every project, from day one | 0 (Hetzner Cloud Firewalls are free; cloud security groups and firewall rules carry no separate charge, to verify per provider) | anyone who deploys | an hour |
| 2 · private admin access | no public SSH or admin UI: Tailscale (Personal free up to 6 users, non-commercial use only; Standard $8, Premium $18 per user per month), Cloudflare Access (free up to 50 users, then $7 per user per month), AWS SSM Session Manager, GCP IAP, Azure Bastion (to verify); or WireGuard you run yourself | more than one admin, any real data, any admin panel | 0 with Cloudflare Access, cloud session managers or WireGuard; a 5-person company on Tailscale Standard: $40 | one person who sets up the tunnel or the identity rules | a day |
| 3 · edge protection | CDN and WAF in front: Cloudflare (free plan includes DDoS protection; WAF rule sets per plan to verify), AWS WAF ($5 per web ACL and $1 per rule per month plus $0.60 per million requests until 31 January 2027; from 1 February 2027 $0.01 per protected resource per hour plus $0.60 per million requests, $5 per million premium requests on top), Google Cloud Armor, Azure Front Door (to verify); rate limits at the edge | public signup or login pages under attack, scraping, a frame or customer that asks for a WAF, PCI DSS public web apps | from 0 to tens a month for small traffic (illustrative) | someone who reads WAF logs and tunes false positives | days |
| 4 · segmented network with egress control | private subnets per tier, no public IPs on workloads, private endpoints to cloud services, outbound only through a proxy or firewall with an allow-list (AWS Network Firewall, GCP Secure Web Proxy, Azure Firewall, all to verify), flow logs | `data` = `sensitive`, PCI DSS cardholder environment, DORA, enterprise policy | NAT gateways and firewall endpoints are billed per hour and per GB (to verify per cloud); often hundreds a month | a platform or network engineer | weeks |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | an exposed database is the commonest small-team breach; closing it costs nothing |
| Tier 1 · first customers | 1 + 2 if [RUN-WHERE](RUN-WHERE.md) chose a VM; on a PaaS, the PaaS row plus admin panels behind SSO or Cloudflare Access | no SSH or admin panel on the internet; one fewer thing to patch in a hurry |
| Tier 2 · growth | 2 + 3 | the edge absorbs abuse; rate limits before credential checks (DOP33) |
| Tier 3 · enterprise or regulated | 3 + 4 | segmentation and egress control are expected by PCI DSS, DORA and most enterprise reviews |
| `ops` = 0 | 1 + 2 with a managed tool, 3 only as a CDN/WAF service | nothing to patch on your side |
| `data` = `sensitive` | at least 2, plan 4 | limit where data can be sent, not only who can come in |
| PaaS (no hosts) | 1 is the platform's: check that the database add-on is private or IP-restricted | the platform's defaults vary; read them |

## Move up when

- A public admin route, dashboard or SSH port exists and more than one person uses it: move to 2.
- Login or signup sees credential stuffing, or bot traffic is more than a few percent of requests (illustrative):
  add edge rate limits and a WAF (3).
- A customer or auditor asks for a WAF, or the app takes card data on its own pages: move to 3.
- Sensitive data and a dependency compromise would let code send it anywhere: plan egress control (4).
- Several services share one flat network and one compromise would reach all databases: segment (4).

## Do not adopt when

- **A bastion VM for two people**: it is one more public host to patch. Use a zero-trust tool or the cloud's
  session manager ([AWS](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html),
  [Google Cloud](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding)).
- **A WAF as the fix for an injection bug**: fix the code; a WAF buys time for a known issue and blocks noise.
- **Egress allow-lists without an owner**: every new API breaks the app and someone opens `0.0.0.0/0`. Start
  with outbound logging, then block.
- **A service mesh for mTLS between two services** on one private network: use TLS to the database and the
  private network first.

## Minimum good setup

**Firewall in front of the host**, not only on it. The provider firewall filters before traffic reaches the
VM; Hetzner's blocks all inbound traffic until a rule allows it ([Hetzner](https://docs.hetzner.com/cloud/firewalls/overview/)).

**Docker bypasses ufw**: published container ports are routed before the ufw rules apply, so a
`-p 5432:5432` is public even with ufw saying deny ([Docker](https://docs.docker.com/engine/network/packet-filtering-firewalls/)).
Publishing is insecure by default; bind to loopback ([Docker](https://docs.docker.com/engine/network/port-publishing/)):

```yaml
# compose.yaml
services:
  api:
    ports: ["127.0.0.1:3000:3000"]   # the reverse proxy on the host reaches it; the internet does not
  db:
    # no ports: reached on the compose network only
```

Or set `"ip": "127.0.0.1"` in `/etc/docker/daemon.json` so every published port defaults to loopback.

**Managed databases**: public access off, in private subnets, the security group allowing only the app's
security group as source. On RDS, reachability is set by the "Public access" option and the security group
([AWS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html)).
Database SaaS (Atlas, Supabase, Neon) with "allow from anywhere" is the dangerous default: restrict to the
app's egress IPs or use private networking, and keep TLS plus authentication (DOP21).

**Admin access**: Tailscale or WireGuard between laptops and hosts, SSH listening only on the tailnet
interface; or Cloudflare Access in front of admin web UIs with the IdP and MFA; or cloud session managers.
GCP IAP needs the firewall to allow only the IAP source range listed in its docs (see Sources) to port 22.

**Edge**: TLS everywhere with automatic renewal; HTTP to HTTPS redirect; HSTS once stable; body size and
rate limits at the proxy (DOP42); real client IP forwarded only from the trusted proxy. If behind Cloudflare,
allow the origin only from Cloudflare's ranges or use a tunnel, or attackers bypass the WAF by hitting the
origin IP.

**Egress** (step 4): deny by default from database subnets; app subnets go out through NAT with flow logs;
an allow-list of the APIs the app calls (payment, email, telemetry).

## Automate

- Steps 1-2: firewall rules, security groups and tunnel ACLs as code (Terraform/OpenTofu, Tailscale ACL file
  in git); a CI check (checkov, trivy config) failing on `0.0.0.0/0` to ports other than 80/443 and on
  `publicly_accessible = true`.
- Step 3: WAF managed rule sets in count mode first, then block; alerts on spikes of blocked requests.
- Step 4: flow logs to storage with retention; a weekly report of new outbound destinations.
- Keep manual on purpose: opening any new inbound port, and exceptions to the egress list.

## Where to look

- **In the repo**: compose `ports:` without `127.0.0.1:`; Dockerfile `EXPOSE`; app `listen(` or `--host 0.0.0.0`
  in config; Terraform `aws_security_group*` with `cidr_blocks = ["0.0.0.0/0"]` on ports 22, 3306, 5432,
  6379, 27017, 9200; `publicly_accessible = true`; `google_compute_firewall` `source_ranges`; `hcloud_firewall`;
  `aws_wafv2_*`, `cloudflare_ruleset`, `cloudflare_zero_trust_access_*`, `cloudflared` config; Tailscale
  `policy.hujson` or `acls`; nginx/Caddy/Traefik configs (`limit_req`, `client_max_body_size`,
  `set_real_ip_from`); Kubernetes `NetworkPolicy`, `Service type: LoadBalancer|NodePort`.
- **Outside the repo** (read-only): `ss -ltnp` on the host (what listens on `0.0.0.0`); `nmap -Pn` against
  your own public IP from outside; `aws ec2 describe-security-groups`, `aws rds describe-db-instances`
  (`PubliclyAccessible`); `gcloud compute firewall-rules list`; `hcloud firewall list`; Shodan or Censys
  lookup of your own IPs; `tailscale status`.

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Database or cache found public | scanner alert, ransom note in the database, provider abuse email | close the port, rotate credentials, check logs for reads, treat as a breach if data was personal (see [SEC-BASELINES](SEC-BASELINES.md)) |
| Locked yourself out with a rule | SSH or console unreachable | provider web console or rescue mode; keep the session manager or tunnel as a second path |
| WAF blocks real users | 403 spikes on a route after a rule change | switch the rule to count, add an exception, then re-enable |
| Origin bypassing the CDN | attack traffic on the origin IP | allow only CDN ranges or use a tunnel; rotate the origin IP |
| Tunnel provider outage | admins cannot reach hosts | the break-glass path (provider console) is documented and tested |

## Cost levers

- Provider firewalls and security groups are free (session managers: check the provider's price page);
  NAT gateways, firewall endpoints and cross-zone data cost the
  most at step 4. Use private endpoints for heavy cloud-service traffic instead of NAT.
- WAF billing is per request: put the CDN cache in front so cached hits are cheap, and scope WAF rules to
  dynamic routes. Recheck AWS WAF costs after the February 2027 pricing change.
- Zero-trust access can be free for small teams: Cloudflare Access up to 50 users, cloud session managers,
  or WireGuard you run; Tailscale's free Personal plan is for non-commercial use only.

## Sources

- [Cloud Firewalls overview](https://docs.hetzner.com/cloud/firewalls/overview/) · Hetzner · free, inbound blocked by default, limits (read 2026-12-04)
- [Packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/) · Docker · published ports bypass ufw; insecure by default; bind to 127.0.0.1 (read 2026-12-04)
- [Port publishing](https://docs.docker.com/engine/network/port-publishing/) · Docker · published ports bypass ufw; insecure by default; bind to 127.0.0.1 (read 2026-12-04)
- [Working with a DB instance in a VPC](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html) · AWS · public access option, private subnets, security groups (read 2026-12-04)
- [Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html) · AWS · no inbound ports or bastion (read 2026-12-04)
- [Using IAP for TCP forwarding](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding) · Google Cloud · source range and role (read 2026-12-04)
- [Tailscale pricing](https://tailscale.com/pricing) · Tailscale · plans and per-user prices (read 2026-12-04)
- [SASE and Zero Trust plans](https://www.cloudflare.com/plans/sase-zero-trust/) · Cloudflare · free to 50 users, $7 per user (read 2026-12-04)
- [Free plan](https://www.cloudflare.com/plans/free/) · Cloudflare · DDoS protection on the free plan (read 2026-12-04)
- [AWS WAF pricing](https://aws.amazon.com/waf/pricing/) · AWS · current prices and the 1 February 2027 model: protected resources, base and premium requests (read 2026-12-04)
