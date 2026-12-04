# Decision cards

A decision card answers one question a DevOps engineer gets asked ("where do we run it?", "do we need
Kubernetes?", "how many servers?"). The experts load the cards of their area and cite one for every
recommendation, so the advice is the same for the same situation and every claim has a source.

A card describes a **decision**, not a product: products appear as options inside it. Each card starts from
the smallest setup that works and says exactly when the next step is worth its cost.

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

The tier is the highest one any of these selects: `org`, `availability`, `regulated`, `data` (`sensitive`
is at least tier 1). The lead states the tier and why; the user can correct it.

## Card format

Every card is a markdown file `cards/<AREA>-<NAME>.md` with these sections, in this order. Keep each card
under about 250 lines; link to sources instead of copying them.

```markdown
# <ID> · <the question, in plain words>

- **Area**: runtime | topology | iac | delivery | observability | incidents | data | security | cost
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
