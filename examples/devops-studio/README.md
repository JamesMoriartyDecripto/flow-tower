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
- **Experts get only their questions.** The lead sends each expert every check it owns (a pass decided by
  code to confirm, the rest to judge), the facts and the system map. It picks experts by goal, at most 7 per round and 2 rounds.
- **A reference pipeline to compare against.** A nested tower draws it: PR checks, build once with an SBOM
  and a signature, integration tests on a real MongoDB, staging, DAST and load tests, a second-person
  approval, canary, rollback. Each stage names the checks it closes.
- **Grounded output.** `check-grounded.mjs` flags every citation whose file or line does not exist at the
  reviewed commit, a quote that is not on the lines it cites (every finding quotes the code it is about), and a workflow diagram that is missing, has a node of no known kind or still has a
  missing step in the target; the lead fixes or drops those findings. Drafted files pass their linters (actionlint and zizmor, shellcheck, hadolint,
  gitleaks) and `check-drafts.mjs` before you see them.
- **Private code stays private.** The lead is your own session, so code goes only to the model vendor you
  already use. The scripts never install or run the target repos' code. Scanners report secrets by path and
  rule, never by value.

## Advice fitted to the team

The context form carries a **profile** (organisation, team, budget, load, promised uptime, data,
deadline, skills, cloud) and the **maturity tier** it gives, from 0 (prototype) to 3 (enterprise).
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

Run a review from your harness (Claude Code, Codex, Pi), in a checkout of this repo or in your own project
after `flow-tower copy devops-studio` (the [flow-tower-use-example](../../skills/flow-tower-use-example/SKILL.md)
skill). `<studio>` is the studio's folder: `examples/devops-studio` here, `./devops-studio` in a copy.

1. Fill in [context-example.md](context-example.md) for your team.
2. Ask the session: *"Follow `<studio>/prompts/lead.md`: review the GitHub organization
   `<org>`, goal ship, context in `<path to the form>`."* The lead makes a run folder outside any repo, named
   `devops-studio-<project>-<run date>`, lists the organization's repos with `repos.mjs`, clones them into
   it and copies the form and `gitleaks.toml` there ([lead.md](prompts/lead.md) § 1-2).
3. The lead runs the scripts (Node 22, no dependencies): `repos.mjs`, `inventory.mjs`, `scanners.mjs`,
   `checks.mjs`, `plan.mjs`, `stale-cards.mjs` and `ready.mjs` (lead.md § 2). `scanners.mjs` runs each scanner
   that is installed. A missing one makes its checks `not-run`, never a pass: install them first (see below).
4. The lead shows you the repo roles it guessed, then runs the cartographer and the panel, and the report goes
   through its gates (lead.md § 5): synthesizer, fact check, `check-grounded.mjs`, the linters,
   `check-drafts.mjs`, the situation judge, `check-reader.mjs`, the reader test, then you.
5. You accept, edit or drop each launch-plan step. Accepted files go to a draft PR per repo.

Keep run folders of private repos out of this repository, for example in your flow-tower user folder.

### Watch a run live

Wire your harness once (`node bin/flow-tower.js hooks install`, see [docs/realtime.md](../../docs/realtime.md)),
open the tower, then start the review in that harness. The tower's `match:` rules light:

- the scripts, the linters on the drafts, the run's branch and its draft PR, from the commands the lead runs;
- the cartographer, each expert, the synthesizer, the fact checker, the judge and the readers, from the description the lead launches them with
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
- **Ready gate.** `scripts/ready.mjs` stops a run before the experts when the team's plan or a scanner
  result is missing (osv-scanner for a repo with a lockfile, gitleaks for every repo).
- **Drafts checked against the repos.** `scripts/check-drafts.mjs` reads every drafted script and unit
  against the repo it deploys, without running the repo's code: a tool called after an install that drops
  the devDependencies it comes from, a build output git ignores that the draft never builds, a Prisma
  schema left half generated, a file the draft points to that no repo or draft has, a step that fails when
  the script runs twice. A drafted deploy script that passed shellcheck and actionlint once deployed neither
  service.
- **Three readers.** The report has a first page for the founder ("In one page": the date, the recommended
  option, one money table, the decisions with a date each, what to tell the customer), a "Done when" column
  in the launch plan, the week in operations, a map of the tools it keeps, a plain glossary and an appendix
  for how it was made. `scripts/check-reader.mjs` checks the sections, the diagrams, the first page, the
  glossary and the "Done when" column; then three fresh readers ([prompts/reader.md](prompts/reader.md): the
  founder, the CTO, a developer new to operations) each need 8 of 10 with no wrong fact and no question
  unanswered. On a real six-repo review they gave 4, 5 and 6 to a report the judge had passed.
- **Tools.** [tools.md](tools.md) lists the 63 tool categories every report answers ("do we need Docker? Kubernetes?
  Kafka? Grafana? Terraform?"), each with the card that decides it; nine (message brokers, background jobs, data
  pipelines, search, end-to-end tests, and the four rows on AI and model operations) have no card yet and are
  decided by judgement. Add a row when a team asks about one.
- **Checks.** Add a row to `checklist.md`. If code can decide it, add a line to the "Facts each check reads"
  table and a predicate in `scripts/checks-rules.mjs`. The test fails when the two disagree.
- **Models.** Chosen by quality per price: the [Artificial Analysis Intelligence Index](https://artificialanalysis.ai/) (read 2026-12-06) gave the shortlist, and a real six-repo review settled each role, through OpenRouter. The lead, the cartographer and the six experts run `openai/gpt-6.2-sol` (57, $1.01 a task): every expert was grounded on the first try at $0.15 to $0.27. Security and the situation judge run `openai/gpt-6.2-astra`: the judge must be strict, and Astra scored a first pass 1 of 5 (on that run's 5-point judge; it now has 7 checks) where `google/gemini-4-neon` gave the same report 5 of 5. The synthesizer runs `anthropic/claude-opus-5.5`: on the same findings Astra and Opus understood the situation equally (2 of 5 before the judge's returns), but Opus wrote three times the report and the runnable drafts ($2.90 against $1.18). The fact checker runs `google/gemini-4-hydrogen` (0 wrong, $0.06). The three readers run `openai/gpt-6.2-sol`. The judge and the fact checker are another family than the synthesizer they check. The measured run cost $14.51: the panel $1.86, the first synthesis $2.90, a first return that rewrote the report $6.04, two targeted returns $0.29 and $0.30, the judges about $3.10. When the harness cannot launch a role on its model, the lead launches it through the
  dev squad's runner ([flow-tower-squad](../../skills/flow-tower-squad/SKILL.md), lead.md § 3). Prices and scores move monthly: re-read them before a run, and change the models in `agents:`.
- **Budget.** The $15 per run in the tower is *illustrative*: 3 to 5 repos with 4 to 6 experts. The
  scripts cost nothing.

## Notes

- The report is advice for a person to check, not a guarantee. In the last evaluation round an independent
  fact check confirmed 78% of the claims it checked in three reports from a source, and found
  three that were wrong. Read the claims table (`run/claims.md`) before you act on a price or a plan feature,
  and check prices on the vendor's page: the cards carry the date they were read.
- Knowledge goes stale fast here. The agents' models know nothing after their training cutoff, so the lead
  gives every agent the run date, and a version, edition, practice or tool status comes from a card, a page
  read in the run, or is marked "to verify". `scripts/stale-cards.mjs` lists the cards whose sources were
  read more than 90 days before the run; the lead re-reads those sources before they are used. The fact
  checker flags an edition that is no longer current and a recommended tool that is deprecated. Keep the
  cards fresh: a card whose sources are a year old will be re-checked in every run.
- The studio reviews delivery and operations only. Law and compliance are out of scope: a control comes with
  the risk it reduces for the service and its data, never with a law that asks for it.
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
- Some harnesses refuse report files written by subagents, so the synthesizer also returns the report as text
  and the lead writes it.
- gitleaks is feature complete and now gets security patches only (its README points to Betterleaks). It is
  still the scanner `scanners.mjs` calls. A replacement needs only a new parser there.

## Sources

Checked on 2026-12-04, editions re-checked on 2026-12-05: each edition of a standard below is the current
one at that date. The checklist's Source column names these.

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
