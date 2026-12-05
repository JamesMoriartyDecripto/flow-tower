# INC-RUNBOOKS · Which runbooks does a service need, and how do we keep them true?

- **Area**: incidents
- **Owner**: observability
- **Related checks**: DOP31, DOP18, DOP19, DOP22, DOP12, DOP36
- **Last checked**: 2026-12-04

## Short answer
Every service that has real users needs five short runbooks in the repo, next to the code: **deploy,
rollback, restore from backup, first response** (the one-page sheet from [INC-RESPONSE](INC-RESPONSE.md)) and
**rotate a secret** (DOP31 asks for the first four). Add **a dependency is down** at tier 2, and **disk
full** and **certificate expiry** at tier 2, or at tier 1 when the app runs on a VM (a PaaS removes that work). Write each as numbered, copy-pasteable commands with the
expected output and a "how do I know it worked" check. Google reports that writing the response down ahead of
time gives roughly a 3x improvement in time to repair. A runbook is only true if someone ran it recently: run
the deploy and rollback ones on every release, the restore one on a schedule ([INC-DR](INC-DR.md)), and turn the steps that
never need judgement into scripts. Move to an executable runbook tool only when several people run the same
procedures often.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · markdown in the repo | `docs/runbooks/*.md`, one per procedure, reviewed in pull requests like code | every service with real users | 0 | anyone who can run the commands | 1-2 days for the first five |
| 2 · runbook linked from every alert | each alert carries a `runbook_url` annotation (Prometheus, Grafana) or the paging tool's runbook field; one runbook per alert that pages | alerts page people ([INC-RESPONSE](INC-RESPONSE.md) step 2+) | 0 | the alert owner | hours per alert |
| 3 · scripts behind the steps | the mechanical parts become scripts or Make targets (`make rollback REV=…`, `scripts/restore.sh`) called by the runbook; CI or a scheduled job runs the safe ones | the same procedure runs monthly or more; steps were mistyped in an incident | 0 | scripting, review | days |
| 4 · executable runbooks / automation platform | job scheduler with access control and audit: Rundeck (open source), AWS Systems Manager Automation, Ansible playbooks via AWX, PagerDuty/incident.io workflows | several teams, separation of duties, audit of who ran what | per-node or per-user fees, or a server to run | platform owner | weeks |
| 5 · regulated procedures | step 3-4 plus approved versions, evidence of each run, annual review and test (DORA Art. 11-12, PCI DSS 12.10, HIPAA contingency plan) | `regulated` not `no` | audit time | a document owner, change approvals | months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1, only deploy and "rotate a leaked secret" | a leaked key is the one emergency a prototype has |
| Tier 1 · first customers | 1 with deploy, rollback, restore, first response, rotate a secret; 2 for paging alerts | recovery in hours needs written steps; the person who knows may be asleep (DOP31) |
| Tier 1 on a VM ([RUN-WHERE](RUN-WHERE.md) chose a VM) | as tier 1, plus disk full and certificate expiry | the team owns the disk and the certificate renewal |
| Tier 2 · growth | 2 + 3, every runbook in the table below (disk full and certificate only where the team runs the host or the certificate) | repeated procedures as scripts; runbooks linked from every page |
| Tier 3 · enterprise or regulated | 3 + 4 or 5 | audit of who ran what, approved versions, tested annually |
| `ops` = 0 | 1 + 3 | the runbook is the ops team; scripts reduce the skill needed at 3 a.m. |
| managed platform (PaaS, managed DB) | 1, shorter | rollback and restore become "press this button or run this CLI command"; still write which button and who has access |

## Move up when
- An alert pages without a link to what to do: step 2 for that alert, or delete the alert.
- A step was mistyped or skipped during an incident, or the same runbook ran three times in a month: script it (step 3).
- The runbook needs production credentials that only one person holds: step 4 (access through the tool, audited), or share through the secret manager with break-glass access.
- An auditor or regulator asks who ran a procedure and when: step 4-5.

## Do not adopt when
- A wiki outside the repo for a small team: it drifts from the code; keep runbooks in the repo, reviewed with the change that breaks them.
- A runbook platform before the tier's markdown runbooks exist: tools do not write procedures.
- Full auto-remediation of steps that can lose data (restore over production, failover with replication lag): automate the steps, keep a human "go" (AWS DR guidance prefers manually initiated, automated failover).
- Long prose runbooks: nobody reads three pages at 3 a.m. One screen of commands, links for background.

## Minimum good setup
**The runbooks** and what each must contain (first response: [INC-RESPONSE](INC-RESPONSE.md)):

| Runbook | Must answer | Tested by |
|---|---|---|
| deploy | how to ship a revision, who gives the "go" (DOP18), how to confirm the running revision (DOP14) | every release |
| rollback | how to return to the previous revision in minutes; what to do when a schema migration ran (forward fix or restore, DOP19) | a rollback in staging per release, or monthly |
| restore | where backups are, who has access, the restore command, how long it took last time vs the RTO ([INC-DR](INC-DR.md), DOP22) | scheduled restore drill |
| rotate a secret | for each secret: where it lives, how to issue a new one, deploy it, revoke the old one, check nothing still uses it (DOP12) | rotate one low-risk secret each quarter (illustrative) |
| dependency down (tier 2) | per external dependency (database, payment, email, auth provider): how it shows up, the provider status page, degrade or queue, who to contact | game day ([INC-DR](INC-DR.md)) |
| disk full (tier 2, or tier 1 on a VM) | find what grew (`du`, `journalctl --disk-usage`, docker images, database WAL/oplog), safe things to delete, and the fix (rotation, retention, DOP35) | an alert at 80% (illustrative) before the runbook is needed |
| certificate expiry (tier 2, or tier 1 on a VM) | how certificates renew, how to force renewal, how to check expiry from outside | an external expiry check alerting at 14 days left (illustrative) |

**Template** (keep to one screen):
```markdown
# Rollback · api
Use when: error rate up after a deploy (alert ApiErrorRate), or a bad release is confirmed.
Who: the on-call engineer; no approval needed for rollback (approval is for deploys).
Time: about 5 minutes. Last run: 2026-11-20 by <role>, in staging.

1. Find the previous revision: `git tag --sort=-creatordate | head -3`
2. Deploy it: `make deploy REV=<previous-tag>`   (expected: "deployed <tag>" and health 200)
3. Check: `curl -fsS https://api.example.com/healthz | jq .version` shows <previous-tag>
4. If a migration ran in the bad release: STOP, see docs/runbooks/restore.md and DOP19 notes.
5. Post in the incident channel: rolled back to <tag> at <time>.

Rollback of the rollback: deploy the bad tag again with step 2.
```

**Certificate expiry is not optional anymore**: Let's Encrypt stopped expiration emails on 2025-06-04 and
is shortening certificate lifetimes (64 days from 2027-02-10, 45 days from 2028-02-16 on the default profile).
Renew automatically (ACME Renewal Information where the client supports it, otherwise at about two thirds of
the lifetime) and monitor expiry from outside:
```sh
# days left on the served certificate (read-only)
echo | openssl s_client -connect api.example.com:443 -servername api.example.com 2>/dev/null \
  | openssl x509 -noout -enddate
```
Uptime Kuma, Gatus and most uptime services can alert on certificate expiry.

Dangerous defaults: runbooks that contain secrets (link to the secret manager instead); a restore command that
targets production by default (default to a scratch target); "rollback" that silently re-runs down-migrations.

## Automate
- Step 1: a CI check that every alert rule has a `runbook_url` and that the file exists (simple grep).
- Step 2-3: scripts for deploy, rollback, restore-to-scratch, certificate check; a scheduled job that restores the last backup to a scratch database and runs a row-count check ([INC-DR](INC-DR.md)).
- Step 4: access-controlled jobs with an audit log (Rundeck, SSM Automation, AWX).
- Leave manual on purpose: the "go" for a production deploy (DOP18), restore over production data, revoking a secret (first confirm the new one works), failover with data-loss risk.

## Where to look
- **In the repo**: `docs/runbooks/**`, `runbooks/**`, `RUNBOOK*.md`, `OPERATIONS.md`, `docs/ops/**`, `playbooks/**` (Ansible), `Makefile` targets named `deploy|rollback|restore`, `scripts/{deploy,rollback,restore,backup}*`; `runbook_url` annotations in Prometheus rule files (`*.rules.yml`, `PrometheusRule`), Grafana alert rules; certbot/acme.sh/Caddy/cert-manager config (`Certificate` resources, `certbot` timers); disk-usage alert rules; a "Last run" line in each runbook (missing = untested).
- **Outside the repo**: date of the last successful rollback (deploy history, `git tag` list, platform release list); last restore drill record; certificate expiry date from outside (`openssl s_client`); the paging tool's runbook links (read-only API).

## Operate it
- **Stale runbook**: a command fails during an incident. Fix it in the postmortem; add "Last run" and a quarterly review; best of all, a scheduled job that runs it.
- **Runbook needs access nobody on call has**: break-glass account documented and tested; or step 4.
- **Rollback impossible after a migration**: expand-contract migrations so the previous revision still works (DOP19); otherwise restore, which is the slow path.
- **Silent certificate renewal failure**: the external expiry alert catches it days ahead.
- **Disk full on the backup target**: backups stop silently; a heartbeat check after each backup (Healthchecks.io-style) pages on a missed run (DOP36).

## Cost levers
- Markdown and scripts cost only time; that is the right spend for tiers 0-2.
- Automation platforms charge per node or per user, or need a server and its upkeep: buy one when audit or many operators demand it, not for a handful of procedures.
- The expensive failure is a long outage from an untested procedure; a monthly 30-minute drill is cheap insurance.

## Sources
- [Introduction](https://sre.google/sre-book/introduction/) · Google SRE book · playbooks give roughly a 3x improvement in MTTR (read 2026-12-04)
- [Accelerating SREs to On-Call](https://sre.google/sre-book/accelerating-sre-on-call/) · Google SRE book · disaster role playing, breaking real things on purpose (read 2026-12-04)
- [Disaster recovery options in the cloud](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html) · AWS whitepaper · manually initiated, automated failover; scheduled restore tests (read 2026-12-04)
- [DR planning guide](https://docs.cloud.google.com/architecture/dr-scenarios-planning-guide) · Google Cloud · write each recovery step as an unambiguous command, plan restore and cleanup (read 2026-12-04)
- [Expiration notification service has ended](https://letsencrypt.org/2025/06/26/expiration-notification-service-has-ended) · Let's Encrypt · no more expiry emails from 2025-06-04 (read 2026-12-04)
- [Decreasing certificate lifetimes to 45 days](https://letsencrypt.org/2025/12/02/from-90-to-45) · Let's Encrypt · 64-day and 45-day dates, ARI, renew at two thirds, monitor (read 2026-12-04)
- [Rundeck](https://github.com/rundeck/rundeck) · project · open-source job scheduler with access control (read 2026-12-04)
- [DORA, Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EU · Art. 11(6) yearly testing of response and recovery plans; Art. 12 documented backup and restoration procedures (read 2026-12-04)
- [45 CFR 164.308](https://www.law.cornell.edu/cfr/text/45/164.308) · HIPAA Security Rule (LII copy) · contingency plan: backup, DR and emergency-mode plans required, testing addressable (read 2026-12-04)
- PCI DSS v4.0.1 requirement 12.10.2 (incident response plan reviewed and tested at least every 12 months): to verify against the standard in the PCI SSC document library; not fetched.
