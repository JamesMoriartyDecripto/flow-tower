# TOPO-EMAIL · How does our app send email (sign-up, password reset, receipts) and land in the inbox?

- **Area**: topology
- **Owner**: runtime
- **Related checks**: DOP16, DOP17, DOP28, DOP36
- **Last checked**: 2026-12-04

## Short answer
Send transactional email through a provider's HTTP API (Amazon SES, Postmark, Resend, SendGrid, Mailgun),
from a subdomain of your own domain (`mail.example.com` or `notify.example.com`), never from the app host's
own mail server. Publish SPF, DKIM (2048-bit) and DMARC for that domain on day one: Gmail requires SPF or
DKIM from every sender, and SPF, DKIM and DMARC from anyone sending more than 5,000 messages a day; Yahoo
and Outlook.com ask the same. Store bounces and complaints from the provider's webhook and stop sending to
those addresses. Staging and CI send to a sink (Mailpit) or the provider's sandbox, never to real people.
Treat the provider as a dependency that can go down: queue and retry, and never fail health on it.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · provider API, shared IPs | One provider's HTTP API from the app (SDK or `fetch`), domain authenticated with SPF/DKIM/DMARC, webhook for bounces and complaints | every tier; all transactional mail | 0-20 (Postmark Free 100/month, US-hosted only; Resend Free 3,000/month, 100/day; Mailgun Free 100/day; SES $0.10 per 1,000; see Sources) | a developer and DNS access | a day |
| 2 · send from a queue | Email is a job: the request writes an outbox row or enqueues, a worker sends with retries and idempotency keys | a lost email costs money or support time (receipts, invites, password reset at volume) | 0 extra (reuses the job queue of [TOPO-SCALING](TOPO-SCALING.md)) | developer | days |
| 3 · separate streams | Transactional and marketing split by subdomain and provider stream or configuration set; marketing gets one-click unsubscribe | you also send newsletters or product updates | 15-100 (provider plan tiers) | developer plus whoever owns marketing | days |
| 4 · dedicated IPs or second provider | Dedicated IPs (SES $24.95/IP/month, needs steady volume to warm up), or a second provider behind a small interface for failover | >100k emails/month steady, a contract on delivery, or one provider outage hurt | 25-500+ | someone who watches deliverability | weeks |
| 5 · self-run MTA | Postfix or similar on your own IPs, with reverse DNS, IP reputation and feedback loops | almost never: a regulator forbids third-party processors and you have mail specialists | staff time dominates | mail admin on call | months |

Why almost never step 5: cloud providers throttle or block outbound port 25 by default (AWS documents a port
25 throttle on EC2 and asks for a removal request), new IPs have no reputation, and every large mailbox
provider asks for valid forward and reverse DNS, TLS and a spam rate under 0.3%. A provider already does
this for every customer.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 on a free plan; staging and local to Mailpit | Sign-up and reset must work and not hit spam; nothing else yet |
| Tier 1 · first customers | 1 + 2 for password reset, invites and receipts | A provider blip must not lose a reset email; bounces handled |
| Tier 2 · growth | 2 + 3; consider 4 for a second provider if email is on the critical path (login by magic link, OTP) | Marketing mail must not damage the reputation of transactional mail |
| Tier 3 · enterprise or regulated | as tier 2 (3 when you also send marketing mail, 4 only at steady volume), provider under a data processing agreement, region chosen, DMARC at `p=reject` | Audit, data residency and spoofing protection |
| Personal or sensitive data | 1-2 with no sensitive content in the body: send a link to the app instead | Email bodies are stored by the provider and by every mailbox they pass |
| Login by email (magic link, OTP) | 2 with a second provider ready (4) | Email down means nobody can sign in |
| No ops people | 1-2 on a managed provider; never 5 | No one to watch IP reputation |

## Move up when
- **A password-reset or receipt email was lost** because the provider timed out during the request → step 2
  (queue, retries, idempotency key).
- **You start sending newsletters or bulk product mail** → step 3: separate subdomain and stream; one-click
  unsubscribe (`List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`) honoured within 2 days.
- **Steady volume above ~100k/month** (illustrative) and shared-IP reputation hurts inbox placement → step 4,
  dedicated IP with warm-up.
- **One provider outage blocked sign-ins** or a contract states delivery targets → a second provider (step 4).
- **DMARC reports show no unknown senders for a month** → raise policy `p=none` → `quarantine` → `reject`.

## Do not adopt when
- **Your own MTA to save money**: the per-email price of a provider is cents per thousand; one blocklisted IP
  costs days. Stay on step 1-2.
- **Dedicated IPs at low volume**: an IP needs steady volume to build reputation; below that, shared pools of
  a good provider deliver better.
- **Two providers for a two-person team at tier 0-1**: one provider plus a queue and an alert is enough; add
  the second only when email is the login path or a contract asks.
- **Sending from the apex domain with `p=reject` before you know every sender** (help desk, CRM, invoices):
  legitimate mail gets rejected. Start at `p=none` with reports.
- **Real addresses in staging data**: one test run mails customers. Use a sink.

## Minimum good setup
**DNS for `mail.example.com`** (values come from the provider's console; illustrative):
```dns
mail.example.com.                 TXT   "v=spf1 include:amazonses.com -all"   ; the provider's include; MAIL FROM domain
sel1._domainkey.mail.example.com. CNAME sel1.dkim.provider.example.         ; DKIM, 2048-bit, provider-rotated
_dmarc.example.com.               TXT   "v=DMARC1; p=none; rua=mailto:dmarc@example.com"
```
- SPF allows at most 10 DNS-lookup terms (`include`, `a`, `mx`...) and should stop at 2 void lookups; over
  that SPF fails with `permerror`. One SPF record per name.
- DKIM keys of at least 1024 bits, 2048 recommended (Gmail). Prefer the provider's CNAME setup so it rotates.
- Alignment: the `From:` domain must match the SPF (Return-Path) or DKIM domain for DMARC to pass; set a custom
  MAIL FROM / Return-Path subdomain at the provider.
- DMARC: start `p=none` with `rua` reports, move to `quarantine`, then `reject`. RFC 9989 (May 2026) replaces
  RFC 7489; it drops `pct` for a `t=y` testing flag, so new records use `t=` rather than `pct=`.
- `CAA` and HSTS are in [TOPO-EDGE](TOPO-EDGE.md); MX records only if you receive mail on that domain.

**App side**
- Provider key from the environment (DOP16), scoped to sending only; one key per environment ([SEC-SECRETS](SEC-SECRETS.md)).
- Send via HTTP API with a timeout (5 s, illustrative) from a worker; store a message id per send.
- Bounce and complaint webhook: verify the provider's signature, mark the address `undeliverable`, never retry
  a hard bounce. SES keeps an account-level suppression list (bounces and complaints) on by default for accounts
  created after 2019-11-25; Gmail does not send complaint data to SES, so watch Postmaster Tools too.
- Rate-limit email-triggering routes (sign-up, reset, invite, "email a friend") per IP and per account, with a
  CAPTCHA on public forms: SES flags sites whose forms are abused for "listbombing" (DOP33, [SEC-API](SEC-API.md)).
- No secrets, tokens with long lives or personal data beyond what is needed in the body; reset links expire.

**Staging and CI (DOP17)**
```yaml
# docker-compose.override.yml for local and staging
services:
  mailpit:
    image: axllent/mailpit        # MIT; SMTP on 1025, web UI and API on 8025 by default
    ports: ["127.0.0.1:8025:8025"]
# app: SMTP_HOST=mailpit SMTP_PORT=1025, or the provider's sandbox/test key
```
SES starts every account in a sandbox per region: only verified recipients, 200 messages per 24 h, 1 per second;
leaving it takes a request answered within about 96 hours. Ask for production access a week before launch.

**Health (DOP28)**: the email provider is not a readiness dependency. `/readyz` stays green when the provider is
down; the queue grows and an alert fires instead. `/livez` checks only the process.

## Automate
- DNS records from code (Terraform/OpenTofu or DNSControl) with the rest of the zone, from tier 2.
- Bounce/complaint webhook into the app; a daily job that counts sends, bounces, complaints and queue age.
- Alerts (DOP36): queue older than 15 minutes, bounce rate over 2%, complaint rate over 0.08% (illustrative,
  below provider limits), webhook signature failures, provider status page incidents.
- Leave manual: DMARC policy changes, dedicated-IP warm-up plans, leaving the SES sandbox.

## Where to look
- **In the repo**: dependencies `@aws-sdk/client-sesv2`, `aws-sdk` SES, `postmark`, `resend`, `@sendgrid/mail`,
  `mailgun.js`/`mailgun-js`, `nodemailer`, `django.core.mail`/`anymail`, `ActionMailer`, `Symfony\Mailer`,
  `PHPMailer`, `smtplib`, `lettre`, `gomail`; env keys `SMTP_HOST`, `SMTP_URL`, `MAIL_*`, `EMAIL_*`,
  `SES_*`, `POSTMARK_*`, `RESEND_API_KEY`, `SENDGRID_API_KEY`, `MAILGUN_*`; `mailpit`/`mailhog`/`maildev` in
  compose files; webhook routes `/webhooks/(ses|postmark|resend|sendgrid|mailgun)`, `bounce`, `complaint`;
  `*.tf` with `aws_ses*`, `aws_sesv2*`, `_domainkey`, `_dmarc`, `v=spf1`; `List-Unsubscribe` headers.
- **Outside the repo** (read-only): `dig +short TXT mail.example.com`, `dig +short TXT _dmarc.example.com`,
  `dig +short CNAME sel1._domainkey.mail.example.com`; a received message's `Authentication-Results` header
  (spf=pass, dkim=pass, dmarc=pass); Google Postmaster Tools spam rate; `aws sesv2 get-account` (sandbox,
  quota, enforcement status), `aws sesv2 list-suppressed-destinations`; provider dashboard bounce and complaint
  rates; DMARC aggregate reports.

## Operate it
- **Mail lands in spam or is rejected (Gmail 5.7.26, Outlook 550 5.7.515)**: check `Authentication-Results`;
  fix SPF lookups over 10, missing DKIM, misaligned `From:`; then check the spam rate.
- **Provider down or slow**: requests still succeed, the queue grows; retry with backoff and the same
  idempotency key; tell users "email may be delayed" for reset and sign-up; switch to the second provider only
  if one is wired (step 4). Covered in the dependency-down runbook of [INC-RUNBOOKS](INC-RUNBOOKS.md).
- **Account under review or paused**: SES reviews at a 5% bounce rate or 0.1% complaint rate and may pause at
  10% or 0.5%. Stop bulk sends, purge bad addresses, answer the support case with what changed.
- **Form abuse (listbombing)**: sends spike from one form; add CAPTCHA and per-IP limits, confirm sign-ups by
  link, block the source.
- **Leaked provider key**: spam sent in your name; revoke the key, rotate, check sending stats ([SEC-SECRETS](SEC-SECRETS.md)).
- **Staging mailed customers**: stop the job, apologise, then route staging to the sink and scrub data
  ([TOPO-ENVIRONMENTS](TOPO-ENVIRONMENTS.md)).

## Cost levers
- At low volume the free tiers and SES's per-thousand price keep email under the price of a coffee; volume
  tiers matter only above tens of thousands a month.
- SES bills $0.12 per GB of attachments: send a link to a file in the bucket ([DATA-FILES](DATA-FILES.md)) instead.
- Dedicated IPs and a second provider are fixed costs: buy them for a contract or a proven outage, not by default.
- Suppressing bad addresses is free and protects the account; sending to them costs money and reputation.

## Sources
- [Postmark GDPR FAQ](https://postmarkapp.com/support/article/1218-gdpr-faq) · Postmark · data stored in the US, no EU hosting (read 2026-12-05)
- [Email sender guidelines](https://support.google.com/a/answer/81126) · Google · all-sender and 5,000+/day requirements, 0.1%/0.3% spam rate, one-click unsubscribe, DKIM key size (read 2026-12-04)
- [Sender best practices](https://senders.yahooinc.com/best-practices/) · Yahoo · SPF/DKIM, DMARC p=none minimum, unsubscribe within 2 days (read 2026-12-04)
- [Outlook's new requirements for high-volume senders](https://techcommunity.microsoft.com/blog/microsoftdefenderforoffice365blog/strengthening-email-ecosystem-outlook%E2%80%99s-new-requirements-for-high%E2%80%90volume-senders/4399730) · Microsoft · 5,000+/day, SPF/DKIM/DMARC, junk from 2025-05-05, 550 5.7.515 (read 2026-12-04)
- [RFC 9989: DMARC](https://datatracker.ietf.org/doc/rfc9989/) · IETF · obsoletes RFC 7489, removes `pct`, adds `t` (read 2026-12-04)
- [RFC 7208 §4.6.4: SPF DNS lookup limits](https://www.rfc-editor.org/rfc/rfc7208#section-4.6.4) · IETF · 10 lookups, 2 void lookups (read 2026-12-04)
- [Amazon SES pricing](https://aws.amazon.com/ses/pricing/) · AWS · $0.10 per 1,000, $0.12/GB attachments, dedicated IP $24.95 (read 2026-12-04)
- [Request production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html) · AWS · sandbox limits, 96 h review, port 25 throttle (read 2026-12-04)
- [Reputation metrics messages](https://docs.aws.amazon.com/ses/latest/dg/reputationdashboardmessages.html) · AWS · 5%/10% bounce, 0.1%/0.5% complaint, listbombing (read 2026-12-04)
- [Account-level suppression list](https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html) · AWS · default since 2019-11-25, hard bounces only, no Gmail complaints (read 2026-12-04)
- [Postmark pricing](https://postmarkapp.com/pricing) · Postmark · Free 100/month, Basic $15 for 10,000 (read 2026-12-04)
- [Resend pricing](https://resend.com/pricing) · Resend · Free 3,000/month and 100/day, Pro $20 for 50,000 (read 2026-12-04)
- [Mailgun pricing](https://www.mailgun.com/pricing/) · Mailgun · Free 100/day, Basic $15 for 10,000 (read 2026-12-04)
- [SendGrid](https://www.twilio.com/en-us/sendgrid) · Twilio · free trial, paid plans (prices to verify on the pricing page) (read 2026-12-04)
- [Mailpit](https://mailpit.axllent.org/) · Mailpit · SMTP capture, web UI, API, relay (read 2026-12-04)
- [Mailpit runtime options](https://mailpit.axllent.org/docs/configuration/runtime-options/) · Mailpit · defaults 1025 SMTP, 8025 UI (read 2026-12-04)
- [axllent/mailpit](https://github.com/axllent/mailpit) · GitHub · MIT license (read 2026-12-04)
