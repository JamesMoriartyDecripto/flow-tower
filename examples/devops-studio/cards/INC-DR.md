# INC-DR · If we lose the server, the account or the region, how fast are we back and what do we lose?

- **Area**: incidents
- **Owner**: data
- **Related checks**: DOP22, DOP20, DOP12, DOP31
- **Last checked**: 2026-12-04

## Short answer
Write two numbers per service with whoever owns the business: **RTO** (how long it may be down) and **RPO**
(how much recent data it may lose). For almost every small team the answer is **backup and restore**:
automatic, off-site, encrypted backups of the database *and* of everything needed to rebuild (IaC and its
state, config, secrets, DNS, container images; database specifics in [DATA-BACKUPS](DATA-BACKUPS.md)), plus a restore drill that measures the real recovery time.
A backup that has never been restored is a hope, not a backup. Go beyond (pilot light, warm standby,
multi-region) only when the RTO is shorter than a rebuild from backups can achieve, or a contract or regulator
requires a second region. Replication is not a backup: it copies deletions and corruption too.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · off-site backups | managed-DB automated backups/PITR, or a dump (`pg_dump`, `mongodump`) shipped by restic/borg to object storage in another provider or account; 3-2-1 (3 copies, 2 media, 1 off-site) | every service with data you cannot regenerate | 0-20 | 1 person | a day |
| 2 · rebuildable + drilled | step 1 plus: the infrastructure rebuildable from the repo (the PaaS config file or bootstrap scripts at first, [IAC-TOOLS](IAC-TOOLS.md) step 2; IaC with state versioned and backed up once [IAC-TOOLS](IAC-TOOLS.md) step 4 is chosen), secrets exported to an encrypted escrow, config in the repo; a restore drill on a schedule with the time measured; written RTO/RPO | tier 1+, `99%`, RTO in hours | storage + a scratch environment for the drill | 1-2 people, scripts or IaC | 1-2 weeks |
| 3 · isolated and immutable copies | backups in a separate account/project with separate credentials, object lock / immutable retention, cross-region copy; ransomware and account compromise covered | `sensitive` data, tier 2+, account takeover is a credible threat | storage x2 + replication fees | IAM skills | days |
| 4 · pilot light | data replicated live to a second region, core infrastructure defined but switched off or scaled to zero, failover scripted | RTO under a few hours that a rebuild cannot meet; region loss in scope | replicated database + idle core (tens to hundreds) | IaC, failover drills | weeks |
| 5 · warm standby | scaled-down but working copy in a second region, scaled up on failover | RTO in minutes to an hour | a second (smaller) production | on-call that has practised failover | weeks-months |
| 6 · multi-site active/active (or hot standby) | full capacity in 2+ regions serving traffic, data consistency designed per write path | `99.95%+` with region loss in scope; a contract term | about 2x production plus engineering | a platform team | months |

AWS's four strategies (backup and restore, pilot light, warm standby, multi-site active/active) map to steps
1-3, 4, 5 and 6. Even at step 6, data corruption or deletion still needs point-in-time backups: the RPO is
then the moment before the damage, not zero.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 if there is any real data, else none | protect real data; a prototype can be rebuilt |
| Tier 1 · first customers | 2 | "recover from any failure in hours" is exactly a drilled rebuild from backups |
| Tier 2 · growth | 2 + 3 | separate account and immutable copies stop one stolen key from deleting prod and backups |
| Tier 3 · enterprise or regulated | 3, plus 4-5 only where the RTO or a regulator demands | DORA asks for tested restore on segregated systems and yearly tests, not for active/active |
| `data` = `sensitive` | at least 3 | encryption, separate credentials, immutable retention; restored data gets the same controls as production |
| `ops` = 0 | 1-2 on managed services | managed DB backups + PITR + a rebuildable config (PaaS file, scripts or IaC) gives most of the value with no one to run a standby |

## Move up when
- The measured restore time in the last drill exceeds the RTO: speed the rebuild first (scripts or IaC, pre-built images, smaller restore units); only then add a standby (step 4-5).
- The RPO is shorter than the backup interval: enable PITR / continuous WAL or oplog archiving before adding a region.
- One set of credentials can delete both production and backups: step 3 now.
- A contract, SLA (`99.95%+`) or regulator names region loss or a secondary site: steps 4-6, priced against the penalty.
- The business impact analysis gives a maximum tolerable downtime shorter than a full rebuild (NIST SP 800-34: RTO must be shorter than MTD).

## Do not adopt when
- Multi-region for a tier 0-2 app with an RTO of hours: it doubles cost and adds the commonest failure (a botched failover) for an event rarer than your own mistakes. Do backups, IaC and drills first.
- Replicas or RAID as "the backup": they replicate the `DROP TABLE`.
- Automatic regional failover on a health check for a small team: false alarms cost data; AWS recommends manually initiated, automated failover.
- Backing up secrets in plain text next to the data: escrow them encrypted, with separate access.
- A DR plan document with no drill: it will be wrong when needed.

## Minimum good setup
**Write the targets** (in `docs/dr.md` or the restore runbook):
```markdown
| Service | RTO | RPO | Strategy | Last drill | Measured restore |
| api + postgres | 4 h | 15 min | backup + PITR, IaC rebuild | 2026-11-12 | 1 h 40 min |
```
Numbers above are illustrative; RTO and RPO are a business decision, not an engineering guess.

**Back up more than the database** (Google: plan backup, restore *and* cleanup; AWS: back up code and
configuration too):

| What | How | Note |
|---|---|---|
| database | managed backups + PITR, or dump + WAL/oplog archiving | test restore to a scratch instance |
| object storage (uploads) | versioning + replication or a copy job to another account | versioning undoes deletes |
| IaC state (once IaC is used) | remote backend with versioning (Terraform S3 backend: bucket versioning "highly recommended"; `use_lockfile = true`, DynamoDB locking is deprecated) | state holds secrets: encrypt, restrict |
| secrets | export from the secret manager to an encrypted escrow (SOPS, age, a sealed vault) held by two people | test that a new environment can be bootstrapped from it |
| config and code | in git, mirrored to a second host | the repo is part of the restore |
| images and artifacts | registry with retention; rebuild path documented | pin base images |
| DNS, TLS, domain registrar | export zone files; registrar account with MFA and a second admin | losing the domain is a disaster too |

Example nightly dump to off-site storage with restic (illustrative; keys from the environment, never the repo):
```sh
pg_dump --format=custom "$DATABASE_URL" | restic backup --stdin --stdin-filename db.dump --tag nightly
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
curl -fsS -m 10 --retry 3 "$HEALTHCHECK_PING_URL"   # heartbeat: a missed run pages (DOP36)
```
CISA asks small businesses to be able to roll back at least seven days and to keep offline copies.

**Drills, from cheapest to fullest** (NIST SP 800-34 matches the depth to the system's impact):
1. Tabletop (1 hour): walk the restore runbook against a scenario ("the cloud account is locked").
2. Restore drill (monthly to quarterly, illustrative): restore the latest backup to a scratch environment, run a data check, record the time against the RTO.
3. Game day / functional exercise: break something real in staging (or a controlled part of production) and recover with the on-call people; Google calls the role-play form a "Wheel of Misfortune".
4. Full failover (only at steps 4-6): switch traffic to the recovery site and back.

### What regulators ask (high level)
- **DORA (EU financial entities)**: documented backup policy with scope and frequency (Art. 12(1)); periodic testing of backup and restore; restore onto systems physically and logically segregated from the source (Art. 12(3)); test business continuity and response and recovery plans at least yearly and after substantive changes, including switchover scenarios for non-microenterprises (Art. 11(6)).
- **HIPAA**: data backup, disaster recovery and emergency-mode operation plans are required; periodic testing is addressable (45 CFR 164.308(a)(7)).
- **US federal and frameworks built on it**: NIST SP 800-34 Rev. 1 (BIA, MTD/RTO/RPO, tabletop for low impact, functional exercise with restore for moderate, full failover for high).
- **SOC 2 / ISO 27001**: auditors ask for the plan, evidence of backups and of a tested restore; exact control wording to verify against the framework the customer names.

## Automate
- Step 1: scheduled backups with a heartbeat on success; retention policy in config.
- Step 2: a scheduled restore of the latest backup to scratch with a sanity query, reporting duration (AWS suggests scheduled automated restores, since restore is a control-plane operation that may be unavailable in a disaster).
- Step 3: backup accounts, object lock and cross-region copies defined in IaC.
- Step 4-6: failover scripted end to end, started by a human.
- Leave manual on purpose: the decision to declare a disaster and fail over; restore over production.

## Where to look
- **In the repo**: `docs/dr*.md`, `docs/runbooks/restore*.md`, `BCP*`; backup scripts (`pg_dump`, `mongodump`, `mysqldump`, `restic`, `borg`, `rclone`) and their cron/systemd timers (`*backup*.timer`); Terraform `aws_backup_plan`, `aws_backup_vault_lock_configuration`, `aws_s3_bucket_versioning`, `object_lock_configuration`, `aws_db_instance.backup_retention_period`, `google_sql_database_instance` `backup_configuration`, `azurerm_*backup*`; `backend "s3"|"gcs"|"azurerm"` blocks and `use_lockfile`; Velero `Schedule` / `Backup` resources; `.sops.yaml`; RTO/RPO strings in docs.
- **Outside the repo**: list of recent backups and their age (cloud console or read-only CLI: `aws backup list-recovery-points-by-backup-vault`, `restic snapshots`); PITR enabled on the database; versioning and object lock on the state and backup buckets; which credentials can delete backups; date and duration of the last restore drill.

## Operate it
- **Backups silently stopped** (expired credentials, full disk): heartbeat check per job; alert on the age of the newest backup.
- **Restore slower than the RTO**: measured in drills, not discovered in a disaster; shrink restore units, pre-stage infrastructure.
- **Backups unreadable** (lost encryption key, version mismatch): drills restore with the escrowed key on a fresh machine.
- **Account compromise deletes everything**: separate backup account, separate credentials, object lock.
- **Failover lost data** (replication lag): check lag before promoting; the runbook states the RPO risk.
- **Restored copy leaks data**: restored environments get production-grade access control, encryption and deletion afterwards (Google DR guide).

## Cost levers
- Storage tiering and retention (daily 7, weekly 4, monthly 6, illustrative) drive the backup bill; compressed dumps of small databases cost cents to a few euros a month.
- Cross-region and cross-provider transfer fees can exceed storage: copy incrementals, not full dumps.
- Standby compute is the big jump: pilot light keeps only data live; warm standby pays for a small copy of everything; active/active pays roughly double. Price each against the cost of the downtime it avoids.
- Drills cost a scratch environment for an hour; tear it down after.

## Sources
- [Disaster recovery options in the cloud](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html) · AWS whitepaper · four strategies, back up config and IaC, replication vs point-in-time, manual failover, scheduled restores (read 2026-12-04)
- [DR planning guide](https://docs.cloud.google.com/architecture/dr-scenarios-planning-guide) · Google Cloud · RTO/RPO definitions, cost vs objectives, cold/warm/hot, test regularly, secure restored data (read 2026-12-04)
- [SP 800-34 Rev. 1](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final) · NIST, 2010, still current; PDF linked from the page · seven-step process, MTD/RTO/RPO, exercise depth by impact level, annual test attestation in templates (read 2026-12-04)
- [Back Up Business Data](https://www.cisa.gov/audiences/small-and-medium-businesses/secure-your-business/back-up-business-data) · CISA · 3-2-1, seven-day rollback, offline copies, scheduled recovery tests (read 2026-12-04)
- [S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3) · HashiCorp · bucket versioning for state recovery, `use_lockfile`, DynamoDB locking deprecated (read 2026-12-04)
- [Accelerating SREs to On-Call](https://sre.google/sre-book/accelerating-sre-on-call/) · Google SRE book · disaster role playing, breaking things on purpose (read 2026-12-04)
- [DORA, Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EU · Art. 11(6), Art. 12 (read 2026-12-04)
- [45 CFR 164.308](https://www.law.cornell.edu/cfr/text/45/164.308) · HIPAA Security Rule (LII copy) · contingency plan specifications (read 2026-12-04)
- [restic](https://github.com/restic/restic) · project · encrypted off-site backups (read 2026-12-04)
- [SOPS](https://github.com/getsops/sops) · project · encrypted secret files (read 2026-12-04)
