# SEC-BASELINES · Which security frames apply to us, what do they ask of operations, and when do we meet them?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP05, DOP06, DOP12, DOP13, DOP17, DOP18, DOP22, DOP27, DOP29, DOP31, DOP36
- **Last checked**: 2026-12-04

This card is engineering orientation, not legal advice. Whether a law applies, and how it was transposed
in your country, is a question for counsel or the competent authority.

## Short answer

Every team should meet a basic hygiene baseline first (CIS Controls Implementation Group 1): it is most of
what every frame asks of operations. Then let the frame follow a real trigger: GDPR the moment you hold
personal data of people in the EU; PCI DSS the moment card data touches your systems (keep it off them with a
hosted payment page); SOC 2 or ISO 27001 when customers ask for a report; NIS2, DORA or HIPAA when your sector
and size put you in scope. The operational core is the same across all of them: named access with MFA,
logs, patching, tested backups, change records and an incident process with reporting deadlines.

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · hygiene baseline | CIS Controls v8.1 IG1 (56 safeguards for small and medium organisations with limited IT expertise); the other SEC cards at their default step | everyone | 0 | the tech lead | weeks, mostly writing down what you do |
| 2 · law-driven minimum | the frames that apply by law or contract: GDPR Art. 32-33, PCI DSS through the smallest SAQ, HIPAA Security Rule; written policies, a risk assessment, a breach procedure, processor agreements | personal data, card payments, US health data | a few hours a month; counsel fees (to verify) | an owner for privacy and security, can be part-time | weeks |
| 3 · attested | SOC 2 Type 2 report or ISO/IEC 27001:2022 certification; evidence collected over an audit period; often a compliance automation tool (Vanta, Drata, Secureframe; prices to verify) | B2B sales stall on security questionnaires; enterprise customers require a report | auditor and tool fees (to verify; usually the largest line); 10-20% of an engineer's time during the period (illustrative) | a compliance owner, engineers producing evidence | 3-12 months |
| 4 · regulated operations | NIS2 essential or important entity, DORA financial entity or critical ICT provider, PCI DSS Level 1 or SAQ D, HIPAA at scale: management sign-off, incident reporting to authorities, resilience testing, third-party registers, CIS Benchmark hardening with evidence | sector and size put you in scope | dedicated staff and external testing (to verify) | security team, GRC function | ongoing |

### What the frames ask of operations

| Frame | Applies to (summary) | What operations must show | Deadlines that change the runbook |
|---|---|---|---|
| **GDPR** ([Reg. 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng)) | anyone processing personal data of people in the EU | Art. 32: measures appropriate to the risk, such as encryption, ongoing confidentiality, integrity, availability and resilience, ability to restore data in time, regular testing. A processor carries Art. 28(2) (no sub-processor without written authorisation), Art. 30(2) (its own record of processing), Art. 32 (security measures) and Art. 33(2) (tell the controller without undue delay) itself | Art. 33: notify the supervisory authority without undue delay and where feasible within 72 hours of becoming aware of a breach |
| **NIS2** ([Dir. 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj/eng)) | medium-sized and larger entities in the listed sectors (digital infrastructure, cloud, managed services and more); "medium" per [Rec. 2003/361](https://eur-lex.europa.eu/eli/reco/2003/361/oj/eng) means 50 or more staff, or above EUR 10 million turnover and balance sheet; some entities regardless of size (to verify in Art. 2); national laws differ | Art. 21(2): risk analysis, incident handling, business continuity and backups, supply-chain security, vulnerability handling, effectiveness checks, cyber hygiene and training, cryptography, access control and asset management, MFA; Art. 20: management approves the measures and is trained | Art. 23(4): early warning within 24 hours of a significant incident, notification within 72 hours, final report within one month |
| **DORA** ([Reg. 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng)) | EU financial entities and, through contracts and oversight, their ICT providers; applies since 2025-01-17 | Art. 9: least-privilege access, strong authentication, documented patch policies; Art. 12: backups and periodic restore tests; Art. 24: a resilience testing programme; Art. 26: threat-led penetration testing at least every 3 years for selected entities; Art. 16: a simplified framework for some small entities | Art. 19 with [Delegated Reg. 2025/301](https://eur-lex.europa.eu/eli/reg_del/2025/301/oj/eng): major ICT incidents get an initial report within 4 h of classification and at most 24 h after awareness, an intermediate report within 72 h, a final report within one month |
| **PCI DSS v4.0.1** ([PCI SSC](https://www.pcisecuritystandards.org/standards/pci-dss/)) | anyone storing, processing or transmitting card data, or able to affect its security | segmentation, hardening, patching, MFA, logging and review, vulnerability scans and tests; future-dated requirements effective since 2025-03-31. PCI DSS 3.3.1 and its sub-requirement on the card verification code: the code is not stored after authorization, even encrypted, and not for card-on-file either | SAQ A (payment page, or every card field in the provider's iframes, with nothing card-related served by your site) dropped 6.4.3 and 11.6.1 but requires confirming the site is not susceptible to script attacks, and keeps quarterly external ASV scans (11.3.2) of the pages that redirect to or embed the payment form ([PCI SSC](https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a)) |
| **HIPAA Security Rule** ([45 CFR 164.312](https://www.law.cornell.edu/cfr/text/45/164.312)) | US covered entities and their business associates handling ePHI | unique user IDs and an emergency access procedure (required); audit controls; authentication; encryption at rest and in transit "addressable" today | a 2025 proposed rule would tighten it; HHS now projects the final rule for July 2027, an aspirational date ([DWT, law firm](https://www.dwt.com/blogs/privacy--security-law-blog/2026/07/hhs-updates-rulemaking-timeframes)) |
| **SOC 2** ([AICPA](https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2)) | voluntary; a CPA's report on controls against the Trust Services Criteria (security, availability, processing integrity, confidentiality, privacy) | the controls you claim, operating over the period: access reviews, change approvals, monitoring, backups, incident response, vendor review | Type 2 covers a period (AWS's reports cover 12 months, [AWS](https://aws.amazon.com/compliance/soc-faqs/)); a first report often uses a shorter period (to verify with the auditor) |
| **ISO/IEC 27001:2022** ([Microsoft summary](https://learn.microsoft.com/en-us/compliance/regulatory/offering-iso-27001)) | voluntary; a certifiable information security management system | risk assessment, statement of applicability, controls chosen from Annex A, internal audit, management review, continual improvement | yearly surveillance audits by an accredited certification body |
| **EU Cyber Resilience Act** ([Commission](https://digital-strategy.ec.europa.eu/en/policies/cyber-resilience-act)) | manufacturers of software or hardware products with digital elements sold in the EU (whether a pure SaaS is in scope: to verify) | vulnerability handling, security updates, SBOM | reporting obligations apply from 2026-09-11; main obligations from 2027-12-11 |
| **CIS Benchmarks** ([CIS](https://www.cisecurity.org/cis-benchmarks)) | voluntary hardening guides for 100+ products (OS, cloud, Kubernetes, databases); PDFs free to download | Level 1: a base that can be applied fairly promptly; Level 2: defence in depth where security is paramount ([FAQ](https://cisecurity.org/cis-benchmarks/cis-benchmarks-faq)) | none; often the evidence auditors accept for "hardened configuration" |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 (only the parts that apply) | no real data yet; avoid collecting what you do not need |
| Tier 1 · first customers | 1 + 2 for GDPR if any EU personal data; PCI via hosted payment page (SAQ A) | the law applies from the first user; scope reduction is the cheapest compliance |
| Tier 2 · growth | 2, 3 when sales ask | a SOC 2 or ISO 27001 report replaces dozens of questionnaires |
| Tier 3 · enterprise or regulated | 3 + 4 | the frame is a contract or a legal duty; operations produce evidence continuously |
| `data` = `sensitive` | at least 2 | health and financial data carry the strictest rules |
| `ops` = 0 | 1-2 on managed platforms; inherit the provider's SOC 2/ISO reports for the layers they run | the shared-responsibility split covers the infrastructure; you still own access, config and data |

## Move up when

- A deal is blocked or delayed by a security questionnaire or a request for a SOC 2 or ISO 27001 report: start
  step 3, scoped to the product the customer buys.
- Headcount passes 50 or turnover and balance sheet pass EUR 10 million and you are in a NIS2 sector: check
  the national NIS2 law and register if required (4).
- A financial-sector customer adds DORA clauses (audit rights, incident notice, exit plans) to your contract:
  you are an ICT third party; prepare evidence (4).
- You start storing or transmitting card numbers yourself: you leave SAQ A; first try to move back to a
  hosted payment page.
- You receive US health data from a covered entity: sign a business associate agreement and apply the HIPAA
  Security Rule.

## Do not adopt when

- **SOC 2 or ISO 27001 before anyone asks**: the audit period costs months of evidence work; meet step 1 and
  keep evidence, then start when a deal needs it.
- **Taking card data on your own servers to save fees**: it pulls your whole network into PCI DSS scope.
- **Copying a policy pack you do not follow**: auditors test what you do against what you wrote; write what
  you do, then improve it.
- **Level 2 CIS hardening on every host by default**: it can break software; apply Level 1, add Level 2 where
  the risk asks for it.

## Minimum good setup

**Launch basics with personal data** (GDPR from the first EU user; in the launch gate, [PROC-ROADMAP](PROC-ROADMAP.md)):
- a processor agreement with every provider that holds the data (hosting, database, email, error tracking,
  analytics), and a list of them with their regions and transfer basis;
- a privacy notice that names those processors, the retention and the contact for requests;
- access and erasure requests answered within a month (Art. 12), with erasure reaching backups when they
  expire (say the backup retention);
- a breach procedure: who decides, the 72-hour clock to the authority when you are the controller (Art.
  33(1)), "without undue delay" to your customers when you process their users' data for them (Art. 33(2)),
  the contact list.

**A report for customers (SOC 2, ISO 27001)** is a company workstream, not an infrastructure setting: scope,
policies, a risk assessment, the vendor list, access reviews and the audit period are owned by a named person
outside the infrastructure work. The infrastructure supplies evidence for the operations criteria (for SOC 2:
logical access CC6, system operations CC7, change management CC8, availability and recovery A1).

Most of the operations evidence any frame asks for already exists if the other cards are followed:

| Evidence | Card and check | What to keep |
|---|---|---|
| access control and MFA, access reviews, leavers | [SEC-ACCESS](SEC-ACCESS.md); DOP06 | MFA enforcement screenshots or API output, quarterly review notes, offboarding tickets |
| secrets and keys managed | [SEC-SECRETS](SEC-SECRETS.md); DOP05, DOP12 | scanner runs, rotation records |
| vulnerability and patch management | [SEC-PATCHING](SEC-PATCHING.md); DOP13 | bot and scan history, triage rule, exceptions with expiry |
| network exposure | [SEC-NETWORK](SEC-NETWORK.md) | firewall rules as code, periodic external scan |
| change management | DOP06, DOP18 | PR reviews, deploy approvals, deploy log |
| backups and restore tests | DOP22 | backup job logs, dated restore test with the time it took |
| logging and monitoring | DOP29, DOP36 | log retention settings, alert routing |
| incident response and notification | DOP31 | runbook with the 24 h / 72 h clocks that apply, contact list for the authority, post-incident reviews |
| testing | DOP17, DOP27 | staging parity, scans or penetration test reports |
| suppliers | none | list of providers that hold data, their reports (SOC 2, ISO 27001), data processing agreements |

Write a one-page incident notice procedure: who decides whether an incident is notifiable, which authority,
which clock (GDPR 72 h; NIS2 24 h and 72 h; DORA 4 h after classification and at most 24 h after awareness,
then 72 h and one month; contractual notice to customers), and the template.

## Automate

- Step 1-2: collect evidence where it is produced (CI logs, IaC, cloud config) instead of screenshots; a CIS
  Benchmark scan of hosts (CIS-CAT, Ubuntu Security Guide `usg`, Lynis) and of cloud accounts (Prowler maps
  findings to CIS, SOC 2, ISO 27001, PCI DSS, HIPAA, NIS2).
- Step 3: a compliance automation tool pulling from the code host, cloud and IdP; alerts on control drift.
- Step 4: continuous control monitoring, register of ICT third parties, scheduled resilience tests.
- Keep manual on purpose: risk acceptance, the decision to notify an authority, management sign-off.

## Where to look

- **In the repo**: `SECURITY.md`, `docs/security/`, `policies/`, `runbooks/` (incident, breach notification,
  restore); `CODEOWNERS`; workflow `environment:` with reviewers; SBOM steps; `prowler`, `checkov`, `cis`
  in workflows; Ansible roles or images named `cis`, `hardening`; DPA or subprocessor lists
  (`subprocessors.md`); payment integration (`stripe`, `adyen`, `checkout` SDKs, hosted page versus card
  fields in your own forms).
- **Outside the repo** (read-only): the customer contracts' security annexes; the cloud's compliance reports
  (AWS Artifact, Google Compliance Reports Manager, Microsoft Service Trust Portal); `prowler <provider>
  --compliance <framework>` with a read-only role; `lynis audit system`; the payment provider's PCI status
  for your account.

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Personal data breach | leak, exposed database, stolen laptop | contain; start the GDPR 72 h clock from awareness; record facts as you go; decide notification with the privacy owner |
| Major ICT incident at a DORA financial entity | outage or compromise classified as major | initial report within 4 h of classification (at most 24 h after awareness), intermediate within 72 h, final within a month |
| Significant incident at an NIS2 entity | outage or compromise with material impact | early warning within 24 h, notification within 72 h, final report within a month |
| Control failed during an audit period | missed access review, unapproved change | record it, fix it, show the corrective action; hiding it is worse in the report |
| Scope creep in PCI | card data appears in logs or your own forms | stop logging it, purge, move to hosted fields or page, reassess the SAQ |

## Cost levers

- Scope is the biggest lever: fewer systems with personal or card data, fewer controls to prove.
- Inherit the provider's attestations for the layers they run (managed database, PaaS) and show only yours.
- Generate evidence from code and logs; screenshots cost hours every audit.
- Start a SOC 2 or ISO 27001 programme when a deal funds it.

## Sources

- [PCI SSC FAQ 1438](https://www.pcisecuritystandards.org/faqs/1438/) · PCI SSC · iframe-hosted fields can qualify for SAQ A (read 2026-12-05)
- [PCI SSC FAQ 1604](https://www.pcisecuritystandards.org/faqs/1604/) · PCI SSC · SAQ A keeps 11.3.2 ASV scans (read 2026-12-05)
- [GDPR, Reg. (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) · EUR-Lex · Art. 32 measures, Art. 33 72-hour notification; processor duties in Art. 28(2), 28(4), 28(10), 30(2), 32(1), 33(2), read on the unofficial consolidated text at gdpr-info.eu because EUR-Lex refused automated access (read 2026-12-05)
- [NIS2, Dir. (EU) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj/eng) · EUR-Lex · Art. 20, 21(2), 23(4); size criterion by reference (read 2026-12-04)
- [Delegated Regulation (EU) 2025/301](https://eur-lex.europa.eu/eli/reg_del/2025/301/oj/eng) · EUR-Lex · DORA incident report time limits: initial 4 h after classification and at most 24 h after awareness, intermediate 72 h, final one month (read 2026-12-04)
- [Recommendation 2003/361/EC](https://eur-lex.europa.eu/eli/reco/2003/361/oj/eng) · EUR-Lex · small and medium enterprise thresholds (read 2026-12-04)
- [DORA, Reg. (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EUR-Lex · Art. 9, 12, 16, 19, 24, 26; application from 2025-01-17 (Art. 64) (read 2026-12-04)
- [Cyber Resilience Act](https://digital-strategy.ec.europa.eu/en/policies/cyber-resilience-act) · European Commission · dates and scope (read 2026-12-04)
- [PCI DSS](https://www.pcisecuritystandards.org/standards/pci-dss/) · PCI SSC · v4.x, SAQ A changes effective 2025-03-31 (read 2026-12-04)
- [RFC on PCI DSS v4.0.1](https://blog.pcisecuritystandards.org/request-for-comments-pci-data-security-standard-pci-dss-v4.0.1) · PCI SSC · feedback on v4.0.1 from 2026-06-03 to 2026-07-20 as PCI SSC begins "the next iteration of PCI DSS"; no new version named, v4.0.1 is the published one (read 2026-12-05)
- [PCI DSS v4.0.1 Requirements and Testing Procedures](https://www.middlebury.edu/sites/default/files/2025-01/PCI-DSS-v4_0_1.pdf) · secondary source (third-party copy of the PCI SSC PDF) · 3.3.1 wording and its sub-requirement on the card verification code, no customized approach (read 2026-12-05)
- [SAQ A updates](https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a) · PCI SSC · v4.x, SAQ A changes effective 2025-03-31 (read 2026-12-04)
- [45 CFR 164.312](https://www.law.cornell.edu/cfr/text/45/164.312) · Cornell LII (US CFR text) · technical safeguards, required versus addressable (read 2026-12-04; hhs.gov refused automated reads)
- [HHS updates rulemaking timeframes](https://www.dwt.com/blogs/privacy--security-law-blog/2026/07/hhs-updates-rulemaking-timeframes) · Davis Wright Tremaine (law firm blog) · Security Rule final action projected July 2027 (read 2026-12-04)
- [SOC 2](https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2) · AICPA · SOC as CPA assurance, five trust services categories (read 2026-12-04)
- [SOC FAQs](https://aws.amazon.com/compliance/soc-faqs/) · AWS · a SOC 2 report covering 12 months (read 2026-12-04)
- [ISO/IEC 27001 offering](https://learn.microsoft.com/en-us/compliance/regulatory/offering-iso-27001) · Microsoft · what the standard requires, yearly audits by an accredited body (read 2026-12-04; iso.org refused automated reads)
- [CIS Benchmarks](https://www.cisecurity.org/cis-benchmarks) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [FAQ](https://cisecurity.org/cis-benchmarks/cis-benchmarks-faq) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [Ubuntu benchmark](https://www.cisecurity.org/benchmark/ubuntu_linux) · CIS · scope, Level 1 and 2, free PDFs, Ubuntu 24.04 and 26.04 benchmarks (read 2026-12-04)
- [CIS Controls IG1](https://www.cisecurity.org/controls/implementation-groups/ig1) · CIS · 56 safeguards for small organisations (read 2026-12-04)
- [Prowler](https://github.com/prowler-cloud/prowler) · Prowler · Apache-2.0, compliance mappings (read 2026-12-04)
