# INC-RESPONSE · Who gets woken up, and what do they do in the first hour?

- **Area**: incidents
- **Owner**: observability
- **Related checks**: DOP36, DOP31, DOP28
- **Last checked**: 2026-12-04

## Short answer
Most small teams need three things before any tool: an alert that reaches a phone, one written page that says
who answers it and what "an incident" is, and a place to tell users (even a pinned post). Name one person on
call per week; a 24/7 rotation needs at least 6 people per site, 8 when one site covers the nights alone
(Google SRE, Being On-Call), so a team below that runs **business-hours on-call plus a best-effort phone
alert**, and says so in what it promises. `99.9%` around the clock then comes from redundancy that heals
without a human (managed HA, two instances behind a health-checked load balancer) plus a business-hours
response promise, or from a staffed rotation ([PROC-TEAM](PROC-TEAM.md)), never from one part-time person. Add a paging service (PagerDuty, incident.io, Grafana IRM, Jira Service Management) when more than
two people share the pager or a contract promises a response time. Add named roles (incident commander,
communications) when an incident needs a second team, is visible to customers, or is still unsolved after an
hour (Google's declare criteria).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · phone alert | An uptime check (Uptime Kuma, Gatus, Upptime, Healthchecks.io for cron jobs, a cloud health check) pushing to a phone app (ntfy, Pushover, Telegram, Slack mobile) | `solo`, `best-effort` or `99%`, `tiny`/`small` load | 0-20 | 1 person, no rotation | an afternoon |
| 2 · named on-call + written process | Step 1 plus a weekly owner, a one-page incident process (severity table, who to call, where to talk), a status page (Upptime, Uptime Kuma status page, Statuspage free, incident.io Basic) | startup, 2-7 people with prod access, `99%`-`99.9%` | 0-100 | 2+ people, business-hours on-call; out-of-hours best effort, written down; `99.9%` only with self-healing redundancy behind it | 1-2 days |
| 3 · paging service with escalation | Schedules, escalation policy (primary, then secondary after N minutes), phone/SMS, acknowledgement, alert grouping. PagerDuty, incident.io On-call, Grafana Cloud IRM, Jira Service Management; open source: self-hosted Alertmanager routing to a push app | contract or SLO promises out-of-hours response; 3+ people share the pager | 0 for up to 3-5 users on free plans; then about 20-25 USD per user (see Cost levers) | 3+ people; a rotation owner | 1 week |
| 4 · incident roles and tooling | Incident commander (IC), operations lead, communications lead, scribe; a declared-incident channel per incident, a live incident document, a status-page update owner, a stakeholder list; Slack/Teams incident bot | scaleup, several teams, customer-visible SLA, `99.9%`+ | per-user fees of an incident platform on top of step 3 | trained ICs (a rota of its own); a 24/7 rotation of at least 6 people per site, 8 for one site alone | weeks; drills |
| 5 · regulated incident management | Step 4 plus classification against the regulator's criteria, reporting clocks, evidence retention, annual tested plan, security incidents handled in a separate track (NIST SP 800-61r3) | `regulated` not `no`: DORA, NIS2, GDPR personal data, PCI DSS, HIPAA | legal and audit time dominate | a named incident-management owner, legal/DPO contact | months |

Opsgenie is not an option for new teams: end of sale 2025-06-04, end of support 2027-04-05 (Atlassian). Teams
still on it plan the move (Atlassian points to Jira Service Management or Compass). Grafana OnCall OSS is
archived (maintenance from 2025-03-11, archived 2026-03-24; its cloud-relayed SMS/phone stopped): do not start
on it; Grafana Cloud IRM is its managed successor.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | someone must know it is down; nobody is paged at night for a prototype |
| Tier 1 · first customers | 2 | a named owner and a written severity table remove the 3 a.m. "is this bad?" debate; free tools cover it |
| Tier 2 · growth | 3, roles from 4 for SEV-1/2 | escalation and acknowledgement matter once several people share the pager; ICs keep big incidents coordinated |
| Tier 3 · enterprise or regulated | 4 + 5 | audited records, reporting clocks, tested plans |
| `ops` = 0, team < 4 | 2, business-hours (a solo developer: step 1 plus step 2's written process and status page, with a named backup person for holidays) | a 24/7 rotation of 2-3 people burns them out; promise `best-effort` out of hours, or buy managed services that page their own staff |
| `regulated` (DORA, NIS2) | 5 | reporting deadlines start at detection or classification: the clock needs a process, not a hero |
| `data` = `personal` or `sensitive` | at least 2, with a security-incident path | a personal-data breach starts the controller's 72-hour clock to the authority (GDPR Art. 33(1)); a processor tells its customer, the controller, "without undue delay" (Art. 33(2)) |

## Move up when
- More than two people take pages, or someone missed a page: step 3 (escalation to a secondary after 5-15 minutes, illustrative).
- A contract or SLO states a response time out of hours: step 3, and price the rotation (people, pay).
- An incident needed a second team, was customer-visible, or ran past an hour of analysis without being declared: name roles (step 4) and declare earlier (Google SRE criteria).
- Pages exceed about two incidents per 12-hour shift for weeks (Google's on-call target): fix alerts before adding people ([OBS-ALERTS-SLO](OBS-ALERTS-SLO.md)).
- The org reaches a regulator's scope (DORA financial entity, NIS2 essential/important entity) or a customer asks for SOC 2: step 5.

## Do not adopt when
- A paid paging platform for one or two people: a phone push and a written "who answers" does the job; spend on fixing the noisy alert instead.
- A 24/7 rotation with fewer than 6 people per site (8 for one site alone): it is either unsustainable or fake. Promise less, or move the operational load to managed services.
- Five incident roles in a three-person startup: the on-call person is IC by default (Google: the IC holds every role not delegated); split the communications role off only when someone else is free.
- A status page nobody updates: it is worse than none. Start with a manual one updated by the IC or the comms lead.
- Building an in-house paging system: phone delivery is the hard part; use a service or a push app.

## Minimum good setup
**Severity table** (adapted from PagerDuty's public guide; keep 3-4 levels for a small team):

| Level | Means | Response |
|---|---|---|
| SEV-1 | most users cannot use the product, data loss or exposure, security breach | page now, IC named, status page within 30 min (illustrative), postmortem required |
| SEV-2 | a core feature broken for many users, or severe degradation | page now, IC named, postmortem required |
| SEV-3 | minority of users, no redundancy left, or likely to escalate | page the owning team in business hours (high urgency if out of hours is promised); roll back if a deploy caused it |
| SEV-4 | no user impact yet (one failed host, a failed batch job) | ticket, fix this week |

Rules that make it work: when unsure between two levels, pick the higher and correct it in the postmortem;
anyone can declare; declaring early costs little (PagerDuty, Google SRE).

**First response checklist** (put it at the top of the runbook index, see [INC-RUNBOOKS](INC-RUNBOOKS.md)):
1. Acknowledge the page; open the incident channel and the live incident document (time, symptom, impact).
2. Assess impact: who is affected, since when, is data at risk.
3. Mitigate first, diagnose later: roll back the last deploy, fail over, scale, disable the feature flag. The SRE workbook order is assess, mitigate, find the root cause, fix, postmortem.
4. Declare a severity; name the IC (by default the person who acknowledged).
5. Communicate: first status update, then on a fixed cadence (every 30 minutes for executives at PagerDuty; pick one and write it down). "If in doubt, post it out."
6. Hand off explicitly at shift end ("you are now IC, ok?") and wait for the acknowledgement.
7. Close: announce resolution, set the postmortem owner ([INC-POSTMORTEM](INC-POSTMORTEM.md)).

**Phone alert in five minutes (step 1)**, illustrative: a cron job that pings Healthchecks.io after the backup,
and an HTTP check on `/healthz` (the combined probe; it must fail on a broken dependency, DOP28) that posts to ntfy:
```sh
# on failure only; on the public ntfy server the topic name is the password: use a long random one or self-host
curl -fsS -m 10 https://api.example.com/healthz || \
  curl -H "Priority: urgent" -d "api health failed on $(hostname)" https://ntfy.sh/<random-topic>
```
Dangerous defaults: alerts to an email nobody reads; one shared team account on the paging tool (no audit,
no escalation); a status page hosted on the same server as the app.

## Automate
- Step 1-2: uptime checks and cron heartbeats; alert routing from the monitoring tool (Alertmanager receivers, Grafana contact points).
- Step 3: schedules and escalation policies as code (Terraform providers for PagerDuty or Grafana; incident.io has an API), so a leaver cannot silently break the rotation.
- Step 4: incident bot opens the channel, the document and the status-page draft; timeline captured from chat.
- Leave manual on purpose: declaring severity (the human judges impact), every public status message (a person approves the wording), and failovers that can lose data (AWS: prefer a manually initiated, automated failover).

## Where to look
- **In the repo**: `RUNBOOK*.md`, `docs/runbooks/**`, `docs/incident*.md`, `ON_CALL.md`, `SECURITY.md` (security contact); `.upptimerc.yml` (Upptime); Gatus `config.yaml` with `endpoints:`; `alertmanager.yml` receivers (`pagerduty_configs`, `webhook_configs`, `opsgenie_configs` = migration due); Terraform resources `pagerduty_schedule`, `pagerduty_escalation_policy`, `grafana_oncall_*`, `opsgenie_*`; Healthchecks.io ping URLs (`hc-ping.com`) in cron or systemd units; `.github/ISSUE_TEMPLATE/*incident*`.
- **Outside the repo**: who is on call now and the escalation policy (paging tool UI or read-only API/MCP); the last test page and its acknowledgement time; status page URL and its hosting (must not share the app's failure domain); the contact list for the regulator or DPO when `regulated`.

## Operate it
- **Missed page** (phone on silent, app logged out): escalation to a secondary after a timeout; a monthly test page.
- **Alert storm**: hundreds of pages for one problem. Group by service in the router; one incident, not one per alert (Google counts incidents, not alerts).
- **Pager fatigue**: more than about two incidents per shift. Treat as a reliability bug; delete or downgrade alerts with no action.
- **Hero mode**: one person fixes everything, nobody else knows how. Rotate, pair new people as secondary, run a "wheel of misfortune" drill ([INC-DR](INC-DR.md)).
- **Status page down with the app**: host it elsewhere (GitHub Pages for Upptime, a SaaS page).
- **Security incident mixed into an ops incident**: switch to the security track (limited channel, evidence preservation, legal) per NIST SP 800-61r3.

## Cost levers
- Free plans cover a small team: PagerDuty Free (up to 5 users, 100 SMS/phone notifications a month), Grafana Cloud IRM Free (3 active users), incident.io Basic (1 on-call schedule, 1 public status page), Statuspage Free (100 subscribers, 2 team members), Healthchecks.io Hobbyist (20 checks). Prices read 2026-12-04; recheck before quoting.
- Paid per user: PagerDuty Professional 21 USD/user/month annual (25 monthly); incident.io Team 15-19 USD/user/month plus 10 for on-call; Grafana IRM Pro from 20 USD per active user; Statuspage Hobby 29 USD/month. Put only people who are actually paged on paid seats.
- The real cost is people: on-call pay or time off in lieu (Google caps it as a share of salary). Fewer, better alerts cost less than a bigger rotation.
- Open source (Uptime Kuma, Gatus, ntfy, Alertmanager) costs a small server and the time to keep it up; it must run outside the failure domain it watches.

## Sources
- [Managing Incidents](https://sre.google/sre-book/managing-incidents/) · Google SRE book · roles, live incident document, handoff, when to declare (read 2026-12-04)
- [Being On-Call](https://sre.google/sre-book/being-on-call/) · Google SRE book · 25% on-call cap, rotation of 8 on one site or 6 per site on two, 2 incidents per 12 h shift, 5 vs 30 min response (read 2026-12-04)
- [On-Call](https://sre.google/workbook/on-call/) · Google SRE workbook · rotation sizing with spare engineer, shift length, compensation (read 2026-12-04)
- [Incident Response](https://sre.google/workbook/incident-response/) · Google SRE workbook · 3Cs, IC/CL/OL roles, mitigation-first order, prepare templates and channels (read 2026-12-04)
- [Severity Levels](https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels) · PagerDuty · SEV-1..5 and "assume the higher" (read 2026-12-04)
- [Different Roles](https://docs.pagerduty.com/ops-guides/incident-response-guide/different-roles) · PagerDuty · IC, deputy, scribe, liaisons (read 2026-12-04)
- [During an Incident](https://docs.pagerduty.com/ops-guides/incident-response-guide/during-an-incident) · PagerDuty · 30-minute executive updates (read 2026-12-04)
- [Incident response process](https://www.atlassian.com/incident-management/handbook/incident-response) · Atlassian handbook · ten-step process, incident manager, Statuspage for comms (read 2026-12-04)
- [SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) · NIST, April 2025 · incident response mapped to CSF 2.0, supersedes Rev. 2 (read 2026-12-04)
- [The evolution of IT operations](https://www.atlassian.com/blog/announcements/evolution-of-it-operations) · Atlassian · Opsgenie end of sale and support dates (read 2026-12-04)
- [grafana/oncall](https://github.com/grafana/oncall) · Grafana · OnCall OSS maintenance mode and archive (read 2026-12-04)
- [PagerDuty pricing](https://www.pagerduty.com/pricing/incident-management/) · PagerDuty · plan limits and prices (read 2026-12-04)
- [incident.io pricing](https://incident.io/pricing) · incident.io · plan limits and prices (read 2026-12-04)
- [Grafana pricing](https://grafana.com/pricing/) · Grafana Labs · plan limits and prices (read 2026-12-04)
- [Statuspage pricing](https://www.atlassian.com/software/statuspage/pricing) · Atlassian · plan limits and prices (read 2026-12-04)
- [Healthchecks.io pricing](https://healthchecks.io/pricing/) · Healthchecks.io · plan limits and prices (read 2026-12-04)
- [Publishing](https://docs.ntfy.sh/publish/) · ntfy · topic name works as a password, `Priority: urgent` (read 2026-12-04)
- [Uptime Kuma](https://github.com/louislam/uptime-kuma) · project · self-hosted monitor with status pages (read 2026-12-04)
- [Upptime](https://github.com/upptime/upptime) · project · GitHub Actions monitor with a Pages status site (read 2026-12-04)
- [GDPR Art. 33](https://gdpr-info.eu/art-33-gdpr/) · unofficial consolidated text · 72-hour breach notification, breach register (read 2026-12-04)
- [DORA, Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EU · Art. 17 incident process, Art. 19 reporting (read 2026-12-04)
- [Delegated Regulation (EU) 2025/301](https://eur-lex.europa.eu/eli/reg_del/2025/301/oj/eng) · EU · initial report 4 h after classification and at most 24 h after awareness, intermediate within 72 h, final within one month (read 2026-12-04)
- [NIS2, Directive (EU) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj/eng) · EU · early warning 24 h, notification 72 h, final report one month (read 2026-12-04)
