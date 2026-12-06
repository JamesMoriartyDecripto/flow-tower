# SEC-BASELINES · Which security baseline do we meet, what does it ask of operations, and when do we add more?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP05, DOP06, DOP12, DOP13, DOP17, DOP18, DOP22, DOP27, DOP29, DOP31, DOP36
- **Last checked**: 2026-12-04

## Short answer

Every team should meet a basic hygiene baseline first (CIS Controls Implementation Group 1). Then add
controls as the data asks: personal or sensitive data needs encryption at rest and in transit, logged access,
a separate backup copy with restore tests, and erasure that survives a restore. Keep card data off your
systems with a hosted payment page: data you never hold cannot leak. Harden hosts and cloud accounts to CIS
Benchmark Level 1 when customers ask for evidence or the team grows. The operational core stays the same:
named access with MFA, logs, patching, tested backups, change records and an incident process.

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · hygiene baseline | CIS Controls v8.1 IG1 (56 safeguards for small and medium organisations with limited IT expertise); the other SEC cards at their default step | everyone | 0 | the tech lead | weeks, mostly writing down what you do |
| 2 · sensitive-data controls | encryption at rest and in transit, logged access to the data, a separate backup copy with restore tests, access reviews, retention and erasure as settings, a written incident procedure | `data` `personal` or `sensitive`, card payments | a few hours a month | an owner for security, can be part-time | weeks |
| 3 · hardened and evidenced | CIS Benchmark Level 1 on hosts and cloud accounts, scanned on a schedule; evidence kept from code and logs | customers ask for evidence of controls; several services or teams | scanner time; open-source scanners cost 0 | an engineer part-time | 1-3 months |
| 4 · continuous control | continuous control monitoring, CIS Level 2 where the risk asks, scheduled resilience tests, external penetration tests | enterprise customers, sensitive data at scale | dedicated staff and external testing (to verify) | security team | ongoing |

### Baselines to start from

| Baseline | What it is | What operations must show | Note |
|---|---|---|---|
| **CIS Controls IG1** ([CIS](https://www.cisecurity.org/controls/implementation-groups/ig1)) | 56 safeguards for small organisations | asset and software inventory, secure configuration, access control, MFA, patching, logs, backups, incident response | the cheapest broad baseline |
| **CIS Benchmarks** ([CIS](https://www.cisecurity.org/cis-benchmarks)) | voluntary hardening guides for 100+ products (OS, cloud, Kubernetes, databases); PDFs free to download | Level 1: a base that can be applied fairly promptly; Level 2: defence in depth where security is paramount ([FAQ](https://cisecurity.org/cis-benchmarks/cis-benchmarks-faq)) | scanners check them automatically |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 (only the parts that apply) | no real data yet; avoid collecting what you do not need |
| Tier 1 · first customers | 1 + 2 if any personal data; card payments through a hosted payment page | a leak of real users' data is the costliest failure at this stage; card data you never hold cannot leak |
| Tier 2 · growth | 2, 3 when customers ask for evidence | more services and people widen the attack surface; scanned configuration stops drift |
| Tier 3 · enterprise | 3 + 4 | customers expect evidence; operations produce it continuously |
| `data` = `sensitive` | at least 2 | health, financial and credential data do the most harm when leaked |
| `ops` = 0 | 1-2 on managed platforms | the provider runs the lower layers; you still own access, config and data |

## Move up when

- A deal is blocked or delayed by a security questionnaire or a request for evidence of controls: start
  step 3, scoped to the product the customer buys.
- You start storing or transmitting card numbers yourself: first try to move back to a hosted payment page;
  every server that touches card data becomes a target.
- You start holding health, financial or identity data: step 2 for the systems that hold it.

## Do not adopt when

- **Taking card data on your own servers to save fees**: it widens what an attacker can reach and what you
  must protect.
- **Copying a policy pack you do not follow**: a document nobody follows hides the real gaps; write what you
  do, then improve it.
- **Level 2 CIS hardening on every host by default**: it can break software; apply Level 1, add Level 2 where
  the risk asks for it.

## Minimum good setup

**Launch basics with personal data** (in the launch gate, [PROC-ROADMAP](PROC-ROADMAP.md)):
- a list of every provider and system that holds the data (hosting, database, email, error tracking,
  analytics), with its region: you cannot protect or erase what you have not found;
- encryption in transit and at rest, and access to the data logged;
- erasure that reaches backups: state the backup retention, and apply erasures again after a restore
  ([DATA-LIFECYCLE](DATA-LIFECYCLE.md));
- an incident procedure: who decides, who tells affected customers, the contact list.

Most of the evidence a customer asks for already exists if the other cards are followed:

| Evidence | Card and check | What to keep |
|---|---|---|
| access control and MFA, access reviews, leavers | [SEC-ACCESS](SEC-ACCESS.md); DOP06 | MFA enforcement screenshots or API output, quarterly review notes, offboarding tickets |
| secrets and keys managed | [SEC-SECRETS](SEC-SECRETS.md); DOP05, DOP12 | scanner runs, rotation records |
| vulnerability and patch management | [SEC-PATCHING](SEC-PATCHING.md); DOP13 | bot and scan history, triage rule, exceptions with expiry |
| network exposure | [SEC-NETWORK](SEC-NETWORK.md) | firewall rules as code, periodic external scan |
| change management | DOP06, DOP18 | PR reviews, deploy approvals, deploy log |
| backups and restore tests | DOP22 | backup job logs, dated restore test with the time it took |
| logging and monitoring | DOP29, DOP36 | log retention settings, alert routing |
| incident response | DOP31 | runbook with the contact list, post-incident reviews |
| testing | DOP17, DOP27 | staging parity, scans or penetration test reports |
| suppliers | none | list of providers that hold data, with their regions |

## Automate

- Step 1-2: collect evidence where it is produced (CI logs, IaC, cloud config) instead of screenshots; a CIS
  Benchmark scan of hosts (CIS-CAT, Ubuntu Security Guide `usg`, Lynis) and of cloud accounts (Prowler).
- Step 3: scheduled scans of hosts and cloud accounts; alerts on configuration drift.
- Step 4: continuous control monitoring, scheduled resilience tests.
- Keep manual on purpose: risk acceptance, the decision to tell customers about an incident.

## Where to look

- **In the repo**: `SECURITY.md`, `docs/security/`, `policies/`, `runbooks/` (incident, restore);
  `CODEOWNERS`; workflow `environment:` with reviewers; SBOM steps; `prowler`, `checkov`, `cis` in
  workflows; Ansible roles or images named `cis`, `hardening`; payment integration (`stripe`, `adyen`,
  `checkout` SDKs, hosted page versus card fields in your own forms).
- **Outside the repo** (read-only): the customer contracts' security annexes; `prowler <provider>` with a
  read-only role; `lynis audit system`.

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Personal data leak | leak, exposed database, stolen laptop | contain; record facts as you go; tell affected customers ([INC-RESPONSE](INC-RESPONSE.md)) |
| A control lapsed | missed access review, unapproved change | record it, fix it, show the corrective action; hiding it costs more trust |
| Card data where it should not be | card data appears in logs or your own forms | stop logging it, purge, move to hosted fields or page |

## Cost levers

- Scope is the biggest lever: fewer systems with personal or card data, fewer controls to run.
- Let managed services run the layers they run (managed database, PaaS) and secure only yours.
- Generate evidence from code and logs; screenshots cost hours every time someone asks.

## Sources

- [CIS Benchmarks](https://www.cisecurity.org/cis-benchmarks) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [FAQ](https://cisecurity.org/cis-benchmarks/cis-benchmarks-faq) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [Ubuntu benchmark](https://www.cisecurity.org/benchmark/ubuntu_linux) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [CIS Controls IG1](https://www.cisecurity.org/controls/implementation-groups/ig1) · CIS · 56 safeguards for small organisations (read 2026-12-04)
- [Prowler](https://github.com/prowler-cloud/prowler) · Prowler · Apache-2.0, compliance mappings (read 2026-12-04)
