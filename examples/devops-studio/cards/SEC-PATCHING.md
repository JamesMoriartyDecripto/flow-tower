# SEC-PATCHING · How do we keep the OS, images, runtimes and dependencies patched without breaking production?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP02, DOP03, DOP11, DOP13, DOP14, DOP39
- **Last checked**: 2026-12-04

## Short answer

Patch by default, triage by exception. Turn on automatic security updates on every host with a planned
reboot, let a bot open dependency and base-image update pull requests that CI tests, scan the lockfiles and
images in CI, and stay on a runtime version that still gets fixes. Triage what is left by exploitation, not
by score: a vulnerability on the CISA Known Exploited list in something internet-facing is fixed in days;
the rest waits for the regular update cycle. Teams without ops people should prefer platforms that patch
the OS for them (PaaS, managed containers, managed databases).

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · let someone else patch | PaaS or serverless runtime, managed database; you patch only your dependencies and runtime version | `ops` = 0, one or two services | included in the platform price | developers | none for the OS |
| 2 · automatic updates + update bot | hosts: `unattended-upgrades` (security pocket) with a reboot window; Dependabot (free on all GitHub plans, including security updates) or Renovate; lockfile scan in CI (osv-scanner, `npm audit`, Trivy) | your own VMs or containers, any team | 0 | someone who merges the bot's PRs weekly | a day |
| 3 · images and triage | minimal, maintained base images (Docker Hardened Images, free under Apache 2.0 with signed SBOMs; distroless; Chainguard), rebuilt on a schedule; image scan in CI and in the registry; triage by KEV and EPSS with written timelines | containers in production, `99.9%`, customers asking for vulnerability SLAs | 0 to a few hundred (commercial image or scanner tiers, to verify) | one owner of the triage queue | weeks |
| 4 · fleet patch management | patch baselines and windows per environment (AWS Systems Manager Patch Manager, Azure Update Manager, Google VM Manager, Landscape, all to verify), staged rollout dev to prod, compliance reports, exceptions with expiry | many hosts, regulated, audit evidence of patch timelines | per-node agent or service fees (to verify) | platform team | months |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 on a PaaS; 2 if [RUN-WHERE](RUN-WHERE.md) chose a VM | automatic security updates and a bot cost nothing |
| Tier 1 · first customers | 1 + the bot and CI scan of step 2 on a PaaS; 2 if RUN-WHERE chose a VM | one person can keep up with weekly grouped PRs |
| Tier 2 · growth | 3 | images and many services need a triage rule, not reading every CVE |
| Tier 3 · enterprise or regulated | 3 + 4 | auditors ask for timelines met and exceptions approved |
| `ops` = 0 | 1 | patching hosts is the work that silently stops first |
| `data` = `sensitive` | at least 2, with an exploited-vulnerability rule of days | data makes every exposed CVE expensive |
| End-of-life runtime found | fix before anything else on this card | no more security fixes; every later CVE is permanent |

## Move up when

- The bot has more than about 20 open PRs, or PRs older than a month (illustrative): group them, set
  automerge for patch updates with passing tests, and name an owner (2 to 3).
- An image scan shows more than a handful of fixable high or critical findings on every build: change the base
  image (3).
- A customer contract or a frame sets remediation times: write them down and measure (3).
- More than about 20 hosts (illustrative), or an auditor asks for patch compliance evidence: move to 4.
- A runtime or OS release is within six months of end of life: plan the upgrade as a project now.

## Do not adopt when

- **Patching by CVSS alone**: most high-score CVEs are never exploited; CISA's Known Exploited Vulnerabilities
  catalog and FIRST's EPSS (probability of exploitation in the next 30 days) are better ordering signals
  ([CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), [EPSS](https://www.first.org/epss/)).
- **Taking every release the day it ships**: compromised package releases are usually caught within days.
  Renovate's `security:minimumReleaseAgeNpm` preset waits 3 days for this reason
  ([Renovate](https://docs.renovatebot.com/presets-security/)); Dependabot has a `cooldown` option
  ([GitHub](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)).
  Security fixes for a known CVE should skip the wait.
- **Fleet patch tooling for three VMs**: unattended-upgrades plus a reboot window is enough.
- **Scanner sprawl**: two scanners on the same lockfile double the triage. Pick one per layer (dependencies,
  image, IaC).

## Minimum good setup

**Hosts (Ubuntu/Debian)**: `unattended-upgrades` is installed by default on Ubuntu and applies the security
pocket daily; reboots are off by default, so kernel and libc fixes do not take effect until someone reboots
([Ubuntu](https://ubuntu.com/server/docs/how-to/software/automatic-updates/)).

```text
// /etc/apt/apt.conf.d/52unattended-upgrades-local
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";   // pick a low-traffic window; stagger replicas
Unattended-Upgrade::Mail "ops@example.com";
```

On a single server a reboot is downtime: announce the window or accept it as part of `99%`. Logs are in
`/var/log/unattended-upgrades/`; alert when `/var/run/reboot-required` is older than 7 days (illustrative).

**Dependencies** (DOP02, DOP13): lockfiles committed; a scan in CI (`osv-scanner scan -r .`, or
`npm audit --omit=dev --audit-level=high`) on every PR and on a weekly schedule, so new CVEs in unchanged
code are found ([OSV-Scanner](https://google.github.io/osv-scanner/usage/)).

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 3 }        # wait for compromised releases to be pulled
    groups:
      minor-and-patch: { update-types: [minor, patch] }
  - package-ecosystem: docker
    directory: /
    schedule: { interval: weekly }
  - package-ecosystem: github-actions    # keeps SHA-pinned actions current (DOP03)
    directory: /
    schedule: { interval: weekly }
```

**Base images** (DOP11): pin by digest and let the bot bump it; rebuild weekly even without code changes so
OS fixes land; prefer minimal images. Docker Hardened Images are free under Apache 2.0, non-root by default,
with signed SBOMs and SLSA Build L3 provenance; the paid tier adds a 7-day SLA for critical and high CVEs
([Docker](https://docs.docker.com/dhi/)). Scan the built image (`trivy image`, `osv-scanner scan image`).

**Scanners are supply chain too**: in March 2026 the `trivy-action` and `setup-trivy` tags and a Trivy
release were hijacked to steal CI secrets ([GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)).
Pin scanner actions and binaries to SHAs or checksums, and give the scan job no secrets.

**Runtimes** (DOP39): stay on a supported LTS. Node.js 20 reached end of life on 2026-04-30; Node.js 22 ends
2027-04-30, 24 on 2028-04-30 ([endoflife.date](https://endoflife.date/api/v1/products/nodejs)). From
Node.js 27 there is one major release a year ([Node.js](https://nodejs.org/en/about/previous-releases)).
Check the OS, the database and the language runtime the same way.

**Triage rule** (write it in the repo, adjust to the profile; numbers illustrative except where noted):

| Finding | Exposed to the internet | Internal only |
|---|---|---|
| On CISA KEV | fix or mitigate in 3 days (the timeline US federal agencies now get for the worst case under [BOD 26-04](https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk)) | 14 days |
| Critical or high, fix available, EPSS high | 14 days | 30 days |
| Everything else with a fix | next regular update cycle | next regular update cycle |
| No fix available | mitigate (config, WAF, disable feature) and record with an expiry | record |

"Remediate" includes mitigating, isolating or removing the component, not only upgrading. NIST frames
patching as routine preventive maintenance with planned windows ([SP 800-40r4](https://csrc.nist.gov/pubs/sp/800/40/r4/final)).

## Automate

- Step 1-2: unattended-upgrades with reboot window; the bot; the CI scan on PR and on schedule; automerge of
  patch-level updates whose tests pass (not for majors, not for the runtime).
- Step 3: scheduled image rebuilds; registry scanning; a KEV feed check against your SBOM (the catalog has a
  JSON feed); tickets created for findings past their date.
- Step 4: patch baselines and maintenance windows per environment; compliance reports.
- Keep manual on purpose: major upgrades of runtime, database and framework; accepting a risk exception.

## Where to look

- **In the repo**: `.github/dependabot.yml`, `renovate.json`, `.renovaterc*`, `renovate.json5`; lockfiles
  (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `poetry.lock`, `uv.lock`, `go.sum`, `Cargo.lock`,
  `Gemfile.lock`, `composer.lock`, `.terraform.lock.hcl`); workflow steps `osv-scanner`, `trivy`, `grype`,
  `npm audit`, `pip-audit`, `snyk`; `osv-scanner.toml`, `.trivyignore` (and how old the ignores are);
  Dockerfile `FROM` (tag, digest, distro, `latest`); `.nvmrc`, `.node-version`, `.tool-versions`,
  `engines`, `runtime.txt`, `python_version`; cloud-init or Ansible `unattended-upgrades`; SBOM steps
  (`syft`, `cyclonedx`).
- **Outside the repo** (read-only): `apt list --upgradable`; `cat /var/run/reboot-required*`; `uptime`;
  `/var/log/unattended-upgrades/`; `systemctl status unattended-upgrades apt-daily-upgrade.timer`;
  `gh api repos/<o>/<r>/dependabot/alerts`; `gh pr list --author app/dependabot`; `node --version` on the
  host; `curl https://endoflife.date/api/v1/products/<product>`; registry scan results.

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Automatic update broke the service | errors after the nightly window; dpkg log names the package | roll back the package or pin it, open an issue, remove the pin within a set time |
| Reboot never happens | `reboot-required` file old; kernel CVEs open | schedule the reboot; on single hosts, a maintenance notice |
| Bot PRs pile up | dozens of open PRs, stale lockfile | group, automerge patches, reserve an hour a week |
| Exploited vulnerability announced | KEV entry, vendor advisory, news | find where it runs (SBOM, image scan, `apt list --installed`), mitigate at the edge if no patch, patch, check logs for exploitation since disclosure |
| Malicious package version | advisory, unexpected network calls in CI | pin to the last good version, rotate secrets that CI or the app could read, rebuild from clean caches |
| End-of-life runtime | scanner or endoflife.date shows EOL | plan the upgrade as a tracked project with a date; isolate meanwhile |

## Cost levers

- The cost is people time: grouping, automerge of tested patch updates and a cooldown cut it most.
- Minimal base images cut findings and therefore triage time; rebuilding is cheaper than triaging.
- Managed platforms move OS patching into the bill; compare with the hours you spend on it.

## Sources

- [Automatic updates](https://ubuntu.com/server/docs/how-to/software/automatic-updates/) · Canonical · installed by default, security pocket, reboot off by default, logs (read 2026-12-04)
- [SP 800-40 Rev. 4](https://csrc.nist.gov/pubs/sp/800/40/r4/final) · NIST · patching as preventive maintenance (read 2026-12-04)
- [Known Exploited Vulnerabilities catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) · CISA · prioritisation input, JSON/CSV feed (read 2026-12-04)
- [BOD 26-04](https://www.cisa.gov/news-events/directives/bod-26-04-prioritizing-security-updates-based-risk) · CISA · issued 2026-06-10, three days plus forensic triage for the worst tier; binding only on US federal agencies (read 2026-12-04)
- [EPSS](https://www.first.org/epss/) · FIRST · 30-day exploitation probability, daily scores, API (read 2026-12-04)
- [Dependabot security updates](https://docs.github.com/en/code-security/dependabot/dependabot-security-updates/about-dependabot-security-updates) · GitHub · grouping, cooldown, free on all plans (read 2026-12-04)
- [options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference) · GitHub · grouping, cooldown, free on all plans (read 2026-12-04)
- [GitHub Security plans](https://github.com/security/plans) · GitHub · grouping, cooldown, free on all plans (read 2026-12-04)
- [Security presets](https://docs.renovatebot.com/presets-security/) · Renovate · 3-day minimum release age presets (read 2026-12-04)
- [OSV-Scanner usage](https://google.github.io/osv-scanner/usage/) · Google · source and image scan commands (read 2026-12-04)
- [Trivy docs](https://trivy.dev/docs/latest/) · Aqua Security · scan targets; the March 2026 compromise and its remediation (read 2026-12-04)
- [GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23) · Aqua Security · scan targets; the March 2026 compromise and its remediation (read 2026-12-04)
- [Docker Hardened Images](https://docs.docker.com/dhi/) · Docker · free tier, Apache 2.0, SBOM and provenance, paid CVE SLA (read 2026-12-04)
- [Node.js releases](https://nodejs.org/en/about/previous-releases) · OpenJS, endoflife.date · LTS status, EOL dates, annual releases from 27 (read 2026-12-04)
- [endoflife.date Node.js](https://endoflife.date/api/v1/products/nodejs) · OpenJS, endoflife.date · LTS status, EOL dates, annual releases from 27 (read 2026-12-04)
