# Decision cards

A decision card answers one question a DevOps engineer gets asked ("where do we run it?", "do we need
Kubernetes?", "how many servers?"). The experts load the cards of their area and cite one for every
recommendation, so the advice is the same for the same situation and every claim has a source.

A card describes a **decision**, not a product: products appear as options inside it. Each card starts from
the smallest setup that works and says exactly when the next step is worth its cost.

## Index

Each expert loads the cards listed for it, and reads another card when a question crosses into it. The lead
and the synthesizer use the cost and process cards to build the target platform and the roadmap.

| Card | Question | Loaded by |
|---|---|---|
| [CD-ARTIFACT](CD-ARTIFACT.md) | What exactly do we deploy, and how do we prove which build it is? | cicd, release, security |
| [CD-DBMIGRATIONS](CD-DBMIGRATIONS.md) | How do schema and data changes ship without breaking the running app? | release, data, testing |
| [CD-PIPELINE](CD-PIPELINE.md) | What runs on every pull request, and what must pass before a merge? | cicd, testing, security |
| [CD-RELEASE](CD-RELEASE.md) | How do we deploy, and how do we take a bad deploy back? | release |
| [COST-FINOPS](COST-FINOPS.md) | What drives our cloud bill, and how do we keep it in check? | lead, synthesizer, runtime |
| [COST-TCO](COST-TCO.md) | Managed service or run it ourselves: which costs less in total? | lead, synthesizer, runtime |
| [DATA-BACKUPS](DATA-BACKUPS.md) | How do we back up the data, and how do we know a restore works? | data |
| [DATA-FILES](DATA-FILES.md) | Where do user files (uploads, exports, attachments) live, and who can read them? | data |
| [DATA-HOSTING](DATA-HOSTING.md) | Who runs our database: a managed service or us? | data |
| [DATA-LIFECYCLE](DATA-LIFECYCLE.md) | How long do we keep each kind of data, and how do we delete and protect it? | data |
| [DATA-SCALING](DATA-SCALING.md) | The database is slow or full: what do we do first? | data |
| [IAC-GITOPS](IAC-GITOPS.md) | Should deploys be pulled by an agent from Git (GitOps), or pushed by CI? | release, runtime |
| [IAC-HOSTS](IAC-HOSTS.md) | How do we configure, patch and rebuild our servers? | runtime |
| [IAC-STATE](IAC-STATE.md) | Where does the IaC state live, and how do we change infrastructure safely? | runtime |
| [IAC-TOOLS](IAC-TOOLS.md) | How do we describe our infrastructure, and with which tool? | runtime |
| [INC-DR](INC-DR.md) | If we lose the server, the account or the region, how fast are we back and what do we lose? | data, observability |
| [INC-POSTMORTEM](INC-POSTMORTEM.md) | How do we learn from an incident so it does not happen again? | observability |
| [INC-RESPONSE](INC-RESPONSE.md) | Who gets woken up, and what do they do in the first hour? | observability |
| [INC-RUNBOOKS](INC-RUNBOOKS.md) | Which runbooks does a service need, and how do we keep them true? | observability, release |
| [OBS-ALERTS-SLO](OBS-ALERTS-SLO.md) | How do we know it is down, and who gets woken up for what? | observability |
| [OBS-LOGS](OBS-LOGS.md) | Where do our logs go, what goes in them, and how long do we keep them? | observability |
| [OBS-METRICS](OBS-METRICS.md) | What do we measure, and where do the metrics live? | observability |
| [OBS-TRACING](OBS-TRACING.md) | Do we need distributed tracing, and how do we start with OpenTelemetry? | observability |
| [PROC-ROADMAP](PROC-ROADMAP.md) | In what order do we do the work to go live, and what do we skip for now? | lead, synthesizer |
| [PROC-TEAM](PROC-TEAM.md) | Who runs production, and how does that change as we grow? | lead, synthesizer |
| [RUN-CONTAINERS](RUN-CONTAINERS.md) | Should we containerize, and what makes a good image? | runtime |
| [RUN-K8S](RUN-K8S.md) | Do we need Kubernetes, and if so what is the minimum good setup? | runtime |
| [RUN-PROCESS](RUN-PROCESS.md) | How do we run the app directly on a VM? | runtime |
| [RUN-WHERE](RUN-WHERE.md) | Where do we run the web app or API? | runtime |
| [SEC-ACCESS](SEC-ACCESS.md) | Who can touch production, how do they prove it, and how do we take it away? | security |
| [SEC-API](SEC-API.md) | How do we keep our API (and any MCP server we expose) from being abused? | security, testing |
| [SEC-BASELINES](SEC-BASELINES.md) | Which security frames apply to us, what do they ask of operations, and when do we meet them? | security |
| [SEC-NETWORK](SEC-NETWORK.md) | What is reachable from the internet, and how do we reach the rest? | security |
| [SEC-PATCHING](SEC-PATCHING.md) | How do we keep the OS, images, runtimes and dependencies patched without breaking production? | security |
| [SEC-SECRETS](SEC-SECRETS.md) | Where do our secrets live, who can read them, and what happens when one leaks? | security |
| [TOPO-EDGE](TOPO-EDGE.md) | What sits between the internet and our app? | runtime, security |
| [TOPO-EMAIL](TOPO-EMAIL.md) | How does our app send email (sign-up, password reset, receipts) and land in the inbox? | runtime |
| [TOPO-ENVIRONMENTS](TOPO-ENVIRONMENTS.md) | Which environments do we need besides production? | release, testing |
| [TOPO-SCALING](TOPO-SCALING.md) | How much capacity do we need, and how do we grow it? | testing, runtime |
| [TOPO-SERVERS](TOPO-SERVERS.md) | How many servers do we need, and where? | runtime |

## The project profile

Every card reads the profile from the context form. Unknown fields stay `unknown`; a card then gives the
answer for the most likely value and names the field that would change it.

| Field | Values |
|---|---|
| `org` | `solo`, `startup`, `scaleup`, `enterprise` |
| `team` | developers; `ops`: people whose job includes running production (0 is common) |
| `budget` | infrastructure money per month: `<100`, `<1k`, `<10k`, `>10k` (EUR or USD) |
| `load` | users and requests: `tiny` (<1 req/s), `small` (<50 req/s), `medium` (<1k req/s), `large` |
| `availability` | promised uptime: `best-effort`, `99%`, `99.9%`, `99.95%+` |
| `regulated` | `no`, or the frame (GDPR special data, PCI DSS, DORA, HIPAA, SOC 2 asked by customers) |
| `data` | `public`, `internal`, `personal`, `sensitive` (health, finance, credentials) |
| `deadline` | time to launch: `days`, `weeks`, `months` |
| `skills` | what the team already runs well (Linux, Docker, Kubernetes, a cloud, Terraform...) |
| `cloud` | preferred provider or `any`; `lock-in`: `fine`, `avoid` |

## Maturity tiers

| Tier | Typical profile | Goal |
|---|---|---|
| 0 · prototype | solo or startup, no real users or data | ship and learn; protect secrets and any real data |
| 1 · first customers | startup, real users, `99%`, budget `<1k` | recover from any failure in hours, know when it is down |
| 2 · growth | scaleup, `99.9%`, several services or teams | repeatable deploys, measured reliability, no single point of failure that matters |
| 3 · enterprise or regulated | enterprise, or `regulated` not `no`, or `99.95%+` | audited change, separation of duties, tested recovery objectives, defence in depth |

The tier is the highest one any of these selects:

- `org`: `solo` and `startup` select 0, `scaleup` 2, `enterprise` 3;
- real users, or `data` `personal` or `sensitive`: at least 1, whatever the `org`;
- `availability`: `99%` selects 1, `99.9%` 2, `99.95%+` 3;
- `regulated` other than `no` selects 3, with two exceptions: GDPR alone, with no special category data,
  selects 1; PCI DSS where the card is entered only on the provider's hosted page or fields (SAQ A) selects
  1 plus the controls that SAQ names ([SEC-BASELINES](SEC-BASELINES.md)), and card data in the team's own
  systems (SAQ D) selects 3.

The lead states the tier and which field selected it; the user can correct it. A regulated frame keeps the
checks it names at their level even when their tier is above the project's (card data under PCI DSS keeps
DOP25, for example).

## Reading a card

A card's "Default by profile" has a row per tier and rows for notable cases (budget, `ops 0`, solo,
regulated, sensitive data). When several rows match, **the most specific one wins**: a budget or team row
over the tier row, and a regulation row over both for the controls the regulation names. A heavier step the
winning row leaves out goes to "not now" with the tier row's reason as its signal to revisit. Say which row
you used.

When two specific rows match (`solo` and a plan row, `ops 0` and a lock-in row), take the lighter of the
two for what to build and the stricter of the two for any control a regulation or the launch gate names,
and say so. A card's short answer is its default for the common case; a "Default by profile" row that
matches the project wins over it.

## Card format

Every card is a markdown file `cards/<AREA>-<NAME>.md` with these sections, in this order. Keep each card
under about 250 lines; link to sources instead of copying them.

```markdown
# <ID> · <the question, in plain words>

- **Area**: runtime | topology | iac | delivery | observability | incidents | data | security | cost | process
- **Owner**: the expert who uses it (cicd, testing, release, runtime, data, security, observability)
- **Related checks**: DOPnn ids this card helps decide, or none
- **Last checked**: YYYY-MM-DD (the date the sources were read)

## Short answer
Three to six lines: the default for most small teams, and the one or two conditions that change it.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
From the minimal option (step 1) to the heaviest. Name real products as examples of each step, with
open-source and managed choices.

## Default by profile
| Profile | Step | Why |
One row per tier (0 to 3), plus rows for notable cases (regulated, sensitive data, no ops people).

## Move up when
Measurable signals only ("more than N services", "deploys block each other", "p99 above the SLO for two
weeks", "a second region is a contract term"). Each with what to do next.

## Do not adopt when
The anti-signals: when the step costs more than it gives, and what to do instead.

## Minimum good setup
For the recommended steps: the concrete settings, files and commands that make it good enough, with
snippets where they help (a systemd unit, a Dockerfile, a workflow, a backup command). Defaults that are
dangerous get named.

## Automate
What to automate at each step, with the tool, and what to leave manual on purpose.

## Where to look
- **In the repo**: files and patterns that show which step the project is on (paths, globs, keys).
- **Outside the repo**: read-only commands, consoles and APIs that confirm it (never a write).

## Operate it
The failures this choice brings, how they show up, and the first response for each. Links to runbook
material.

## Cost levers
What drives the bill at each step and how to cut it without cutting reliability.

## Sources
- [Title](url) · publisher · what it supports (read YYYY-MM-DD)
Prefer primary sources: vendor and project documentation, standards (NIST, OWASP, CNCF, SLSA), the Google
SRE books, DORA research. Name a blog only for first-hand experience reports, and say so.
```

Numbers in a card (prices, thresholds) are illustrative unless a source states them; say which.
