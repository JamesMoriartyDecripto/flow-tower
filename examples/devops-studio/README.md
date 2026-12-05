# DevOps Studio

A production-readiness review of a service, made from its repositories. Point it at one or more repos and
ask one of three questions:

- `review`: what is already good, and what is missing?
- `test`: what test strategy and pipeline does it need?
- `ship`: what is the path to production?

Scripts read the repos and check a written checklist ([DOP01-DOP42](checklist.md)). A panel of DevOps
experts, run as subagents of your own harness session, judges only what the scripts leave open. Every
finding cites a file and line, and a script checks those citations before you read the report. You get:

- a verdict, where to run the service and its monthly bill, and what availability the team can honestly
  promise, in minutes of downtime and who responds;
- the DevOps workflow drawn twice, as it runs today and as it should run in production: every step from a
  commit to production and back (rollback, restore, incident), each marked as run by a tool, by a person or
  missing;
- an ordered launch plan with owners from your team and effort in days: a short launch gate, the first
  month, and what to skip for now with the signal to revisit it;
- how to run it (deploy and roll back, backups and restore, alerts, routine) and what to do when it breaks;
- what is already good and each finding, with evidence and the fix;
- draft files for each repo (workflows, deploy and rollback scripts, runbooks), opened as a draft PR once
  you accept them.

Nothing is deployed. The worked case is an HTTP API for financial institutions with a MongoDB data layer,
where a missed control is costly: the checklist and the [reference pipeline](towers/reference-pipeline.tower.yaml)
follow it, but the checks read the project's context: its stage (prototype, pre-production, production), its
deploy model (manual or pipeline), its artifact (a git checkout, an image, a package) and what the code host plan
offers. A team that deploys by hand with pm2 or systemd gets advice for that, not a Kubernetes plan.

## What it shows

- **Facts before opinions.** `inventory.mjs` and `checks.mjs` decide every check that code can decide. A
  pass needs evidence, so the "already good" list never comes from a model. Each repo gets a role (service,
  MCP server, IaC, ops, static site, library) and only the checks for that role.
- **Honest statuses.** Besides pass, fail and open, a check can be `n/a`, `unavailable` (the plan lacks the
  feature, so the expert proposes a compensating control) or `not-run` (the scanner is not installed). A
  missing scanner is never a pass.
- **Experts get only their questions.** The lead sends each expert its own open and failed checks, the
  facts and the system map. It picks experts by goal, at most 7 per round and 2 rounds.
- **A reference pipeline to compare against.** A nested tower draws it: PR checks, build once with an SBOM
  and a signature, integration tests on a real MongoDB, staging, DAST and load tests, a second-person
  approval, canary, rollback. Each stage names the checks it closes.
- **Grounded output.** `check-grounded.mjs` flags every citation whose file or line does not exist at the
  reviewed commit, a quote that is not on the lines it cites (every finding quotes the code it is about), and a workflow diagram that is missing, has a node of no known kind or still has a
  missing step in the target; the lead fixes or drops those findings. Drafted files pass their linters (actionlint, hadolint, kubeconform, terraform validate)
  before you see them.
- **Private code stays private.** The lead is your own session, so code goes only to the model vendor you
  already use. The scripts never install or run the target repos' code. Scanners report secrets by path and
  rule, never by value.

## Advice fitted to the team

The context form carries a **profile** (organisation, team, budget, load, promised uptime, regulation, data,
deadline, skills, cloud) and the **maturity tier** it gives, from 0 (prototype) to 3 (enterprise or regulated).
Each check applies from its own tier; below it the check is `later`, with the tier it starts at.

The experts answer from **[decision cards](cards/README.md)**, one per question a DevOps engineer gets asked
(where to run it, how many servers, Kubernetes or not, IaC, releases, logs and alerts, backups, secrets, email,
files, cost, who is on call). Each card is a ladder from the smallest setup to the heaviest, with the default
per tier, measurable signals to move up, when not to adopt, a minimum good configuration, where to look and
dated sources. `inventory.mjs` reports which step of each card a repo is on. [architectures.md](architectures.md)
puts the defaults together per tier, and shows one API under a startup profile and under a bank vendor's.

## Run it

View the tower:

    node bin/flow-tower.js examples/devops-studio

Run a review from your harness (Claude Code, Codex, Pi) in a checkout of this repo:

1. Copy [context-example.md](context-example.md) to a run folder outside any repo and fill it in.
2. Ask the session: *"Follow examples/devops-studio/prompts/lead.md: review ~/code/api and ~/code/worker,
   goal ship, context in ~/runs/2026-12/context.md."*
3. The lead runs the scripts (Node 22, no dependencies):

       node examples/devops-studio/scripts/inventory.mjs ~/code/api ~/code/worker --context run/context.md --out run/facts.json
       GITLEAKS_CONFIG="$PWD/examples/devops-studio/gitleaks.toml" node examples/devops-studio/scripts/scanners.mjs run/facts.json
       node examples/devops-studio/scripts/checks.mjs run/facts.json --out run/scorecard.json

   `scanners.mjs` runs each scanner that is installed. A missing one makes its checks `not-run`, never a
   pass: install them first (see below).
4. The lead shows you the repo roles it guessed, then runs the panel. The synthesizer returns the report,
   the lead writes `run/report.md`, a fact checker settles each product, price, legal and guarantee claim
   against the cards and the vendors' pages (`run/claims.md`), and `check-grounded.mjs run/report.md
   run/facts.json` checks every citation against the reviewed commit.
5. You accept, edit or drop each launch-plan step. Accepted files go to a draft PR per repo.

Keep run folders of private repos out of this repository, for example in your flow-tower user folder.

### Watch a run live

Wire your harness once (`node bin/flow-tower.js hooks install`, see [docs/realtime.md](../../docs/realtime.md)),
open the tower, then start the review in that harness. The tower's `match:` rules light:

- the scripts, the linters on the drafts, the run's branch and its draft PR, from the commands the lead runs;
- each expert, the synthesizer and the fact checker, from the description the lead launches them with
  (`DevOps release`): Claude Code passes it to every event of that subagent as its role;
- the cards, the reference pipeline, the facts and the scorecard when an expert reads them, a vendor skill or a
  read-only MCP server when an expert uses one, and the report when the synthesizer writes it.

The rules recognise a run by its scripts, its `DevOps` subagents, its run folder (`devops-studio-<project>-<run
date>`) and its `devops-studio/` branch. The request, the repos, the context form, the consent, the choice of a
second round and your review happen in the chat, with no event of their own, and a `gh api` call carries no
mark of the run, so those nodes stay unlit. Work on this repository lights nothing, and the dev squad's own `security`
or `release` runs no longer light the experts of the same name.

### Install the scanners

All are open source. On macOS or Linux with Homebrew:

    brew install gitleaks osv-scanner hadolint actionlint zizmor semgrep checkov

Without Homebrew, take gitleaks, osv-scanner, hadolint and actionlint from their GitHub releases (check the
published checksums), and the Python ones with [uv](https://docs.astral.sh/uv/):
`uv tool install zizmor`, `uv tool install semgrep`, `uv tool install checkov`. Add your project's own key
formats to [gitleaks.toml](gitleaks.toml): the default rules miss keys that look like UUIDs.

## Adapt it

- **Experts.** Each one is a prompt in [prompts/](prompts). Add one (for example a frontend or a mobile
  expert) in `agents:` and in the `panel` layer, give it checks as owner in `checklist.md`, and add it to
  the goal table in `lead.md`.
- **Checks.** Add a row to `checklist.md`. If code can decide it, add a line to the "Facts each check reads"
  table and a predicate in `scripts/checks-rules.mjs`. The test fails when the two disagree.
- **Models.** Experts default to `claude-sonnet-5-5`. Security and the synthesizer default to
  `claude-opus-5-5`: a missed finding costs most there, and the synthesizer settles the experts' conflicts by
  reading the code. The fact checker defaults to `claude-sonnet-5-5` with web access. Change them in `agents:`.
- **Budget.** The $15 per run in the tower is *illustrative*: 3 to 5 repos with 4 to 6 experts. The
  scripts cost nothing.

## Notes

- The report is advice for a person to check, not a guarantee. In the last evaluation round an independent
  fact check confirmed 78% of the product, price and legal claims in three reports from a source, and found
  three that were wrong. Read the claims table (`run/claims.md`) before you act on a price, a plan feature
  or a legal duty, and check prices on the vendor's page: the cards carry the date they were read.
- Knowledge goes stale fast here. The agents' models know nothing after their training cutoff, so the lead
  gives every agent the run date, and a version, edition, practice or tool status comes from a card, a page
  read in the run, or is marked "to verify". `scripts/stale-cards.mjs` lists the cards whose sources were
  read more than 90 days before the run; the lead re-reads those sources before they are used. The fact
  checker flags an edition that is no longer current and a recommended tool that is deprecated. Keep the
  cards fresh: a card whose sources are a year old will be re-checked in every run.
- The studio reviews delivery and operations only. Legal and regulatory mapping is out of scope; the DORA
  articles below are cited where an engineering practice supports them.
- Trivy, named in the first plan (#476), is not called. Its filesystem scan repeats osv-scanner on the
  dependencies, and an image scan needs a built image, which the tower never builds. The experts may still
  propose it for the team's pipeline (RUN-CONTAINERS, SEC-PATCHING).
- osv-scanner queries the public OSV.dev API: package names, versions, ecosystems and file hashes leave the
  machine, never the code. The other scanners run offline. When even the dependency list of a private repo
  must stay local, leave osv-scanner off `PATH` for the run (`scanners.mjs` then reports it as not run) and
  scan by hand with `osv-scanner scan source --offline-vulnerabilities --download-offline-databases`.
- The scripts read the repos and run git and the scanners inside them. Git obeys a repo's own `.git/config`,
  which a normal clone writes locally; a repo received as a folder or an archive with its `.git` is cloned
  fresh into the run folder first.
- Harnesses refuse report files written by subagents, so the synthesizer returns text and the lead writes the
  report.
- PCI DSS applies only if the API stores, processes or transmits cardholder data, or can affect the
  security of the card-data environment. Otherwise leave it out of the context.
- gitleaks is feature complete and now gets security patches only (its README points to Betterleaks). It is
  still the scanner `scanners.mjs` calls. A replacement needs only a new parser there.
- DORA has two meanings here. The EU regulation (Regulation (EU) 2022/2554) is the regulatory frame.
  DORA's software delivery metrics (dora.dev) are five numbers the observability expert may propose to
  track. They are unrelated.

## Sources

Checked on 2026-12-04, editions re-checked on 2026-12-05: each edition of a standard below is the current
one at that date. The checklist's Source column names these.

- **DORA, Regulation (EU) 2022/2554**, [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng), applies
  from 17 January 2025.
  - Art. 9(4)(e), change management: changes "are recorded, tested, assessed, approved, implemented and
    verified in a controlled manner" (DOP06, DOP18).
  - Art. 24(1) and 25(1), resilience testing: the testing programme includes "performance testing, end-to-end
    testing and penetration testing" (DOP17, DOP27).
  - Art. 12, backups and restoration (DOP22).
  - Art. 17-19, incident management, classification and reporting (DOP31).
- **NIST SP 800-218 SSDF v1.1**, [csrc.nist.gov](https://csrc.nist.gov/pubs/sp/800/218/final) (final, Feb 2022;
  the v1.2 draft, [SP 800-218 Rev. 1](https://csrc.nist.gov/pubs/sp/800/218/r1/ipd), was published on 17 December 2025 and its comments closed on 30 January 2026; check whether it is final before citing v1.2). Practices PO.3, PO.5, PS.1, PW.7, PW.8, RV.1.
- **OWASP API Security Top 10 2023** (no newer API edition; the web app list is the
  [OWASP Top 10:2025](https://top10.owasp.org/2025/)), [api-security.owasp.org](https://api-security.owasp.org/editions/2023/en/0x11-t10/):
  "APIs tend to expose endpoints that handle object identifiers, creating a wide attack surface of Object
  Level Access Control issues." (DOP10, DOP26, DOP29).
- **OWASP ASVS 5.0.0**, [asvs.owasp.org](https://asvs.owasp.org/) (DOP26).
- **SLSA v1.2**, [Build track](https://slsa.dev/spec/v1.2/build-track-basics) (DOP14).
- **OpenSSF Scorecard checks**, [docs/checks.md](https://github.com/ossf/scorecard/blob/main/docs/checks.md):
  Pinned-Dependencies, Token-Permissions, Branch-Protection (DOP02, DOP04, DOP06, DOP11).
- **GitHub Actions secure use reference**, [docs.github.com](https://docs.github.com/en/actions/reference/security/secure-use):
  "Pin references to actions to a commit SHA in your workflow files." Also least-privilege `GITHUB_TOKEN`
  and OIDC instead of long-lived secrets (DOP03, DOP04, DOP05).
- **GitHub workflow dependency lockfiles**, [docs.github.com](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles):
  "For repositories that adopt a lockfile, SHA pinning within workflow files is no longer necessary"; calls to
  reusable workflows are not covered and still need a full SHA (DOP03).
- **MongoDB security checklist**, [mongodb.com](https://www.mongodb.com/docs/manual/administration/security-checklist/):
  "Enable access control and specify an authentication mechanism." and "Configure MongoDB to use TLS/SSL for
  all incoming and outgoing connections" (DOP21, DOP25).
- **MongoDB production notes**, [production notes](https://www.mongodb.com/docs/manual/administration/production-notes/),
  [replica set architectures](https://www.mongodb.com/docs/manual/core/replica-set-architectures/) ("The
  standard replica set deployment for a production system is a three-member replica set.") and
  [backups](https://www.mongodb.com/docs/manual/core/backups/) (DOP22, DOP23, DOP24).
- **Google SRE workbook, Implementing SLOs**, [sre.google](https://sre.google/workbook/implementing-slos/) (DOP30).
- **DORA software delivery metrics**, [dora.dev](https://dora.dev/guides/dora-metrics/), five metrics as of
  January 2026.
- **PCI DSS v4.0.1**, [PCI SSC document library](https://www.pcisecuritystandards.org/document_library/): the
  published version at 2026-12; PCI SSC began the next iteration with a request for comments, June to July 2026, and has named no new version.
  Requirement 6.2 applies to bespoke and custom software, per the
  [v4.0 SAQ D](https://listings.pcisecuritystandards.org/documents/PCI-DSS-v4-0-SAQ-D-Merchant.pdf). The
  v4.0.1 text is behind a license and was not read.
- **Tools**:
  - [Testcontainers MongoDB](https://testcontainers.com/modules/mongodb/) (DOP08)
  - [Schemathesis](https://schemathesis.readthedocs.io/en/stable/) (DOP10)
  - [gitleaks](https://github.com/gitleaks/gitleaks) (DOP12)
  - [osv-scanner](https://google.github.io/osv-scanner/) (DOP13)
  - [OSV-Scanner offline mode](https://google.github.io/osv-scanner/usage/offline-mode/) · what the online mode sends (read 2026-12-05)
  - [hadolint](https://github.com/hadolint/hadolint) (DOP11)
  - [actionlint](https://github.com/rhysd/actionlint)
  - [Trivy](https://trivy.dev/docs/latest/guide/)
  - [Syft](https://github.com/anchore/syft) and [Cosign](https://docs.sigstore.dev/cosign/signing/signing_with_containers/) (DOP14)
  - [ZAP API scan](https://www.zaproxy.org/docs/docker/api-scan/) (DOP27)
  - [k6](https://grafana.com/docs/k6/latest/) (DOP32)
