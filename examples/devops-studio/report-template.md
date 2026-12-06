# Going to production: <service>

Run date · goal · tier and the field that selected it. One line; the repos, commits, experts and check
counts go to "About this review" at the end.

The report has three readers, and each one must be able to act on it: the founder who does not read code,
the CTO who owns operations, and a developer of the team who has never run production. The first page is
the founder's, the Decision is the CTO's, and every launch-plan row says when it is done. Every abbreviation
and every code the report uses is in the Glossary, in plain words. How the report was made goes to the
Appendix at the end. `check-reader.mjs` checks the sections, the first page, the Glossary and the "Done
when" column; three readers then score the report (`prompts/reader.md`).

## In one page

For the founder, in plain words: no roadmap code, gate code, check id, row number, card name or file path.
At most 30 lines.

- **The launch**: whether the service can launch with the customer on the team's date: **yes**, **yes if**
  (the one condition) or **no**, and the realistic range of dates, with what it rests on.
- **What we recommend**: one option, why, and what it costs: the product work that waits, the money.
- **Money**: one table in one currency (convert any other at the rate and date stated): what is paid each
  month and what is paid once, the team's own estimates included, a line not priced yet marked "to verify",
  and the total as a range.
- **Decisions for the founders**: each with what it costs, who decides, and the date it is needed by.
- **What to tell the customer**: the promise for the beta (support hours, how much data can be lost, how
  long recovery takes), in a few sentences that can be sent as they are.
- **The biggest risk**: one sentence.

## Decision

One page, for the person who decides, in plain words: no check id, roadmap code or file path without the
words that say what it is. At most 40 lines.

- **Verdict**: **ready**, **ready after the launch gate** or **not ready**, and what would change it, in one
  sentence. When the work does not fit, list the options and **recommend one**, with the reason.
- **The date**: the team's launch milestone, whether the launch gate fits the team's capacity before it
  (see Capacity), and the one thing that would make it slip.
- **This week**: the five most urgent actions, one line each, with the owner and the risk it removes. A
  known problem with a deadline (an open vulnerability, an expiring token) comes first.
- **Cost**: the monthly bill as one number or a range, and what is not priced yet.
- **Already solid**: three items at most.
- **Biggest risk if nothing changes**: one sentence.

## Capacity

The work against the people who do it. Available days until the launch milestone: people × working days ×
the share of their time for operations. That share comes from the form; when the form leaves it out, from
the team's roadmap, decisions or contributing guide, cited; only when none of them states it, 50%, listed in
Assumptions. The launch gate and the
tier's before-launch steps, in days, against that. When they do not fit, say what moves after the launch,
by name, and what that costs in risk; never call a plan that does not fit "tight but real".

## How the system works

From `system.md`, checked against the code: one table, one row per component (service, worker, queue,
scheduled job, external client, bot, the people who operate it): what it does in one sentence, where it
runs, how it starts, what it calls, what it writes, evidence. Then the diagram and one piece of work end to
end. A component in a repo outside the review says so. Every term the team explained during the run is
explained here in its words; one nobody answered is in Open questions, never guessed.

## What the team already plans

From facts.json `plan`: the open milestones that change how the service is built, deployed or run, each
with its due date, its open and closed issues, and what this report does with it (confirms it, moves it,
adds to it). Open issues the team already tracks for a launch risk (a vulnerability, a restore test, a
deploy pipeline) are named here: the launch plan builds on them, it does not propose them again. The
deadline is the date of the milestone the team set for the launch, when there is one.

## DevOps workflow

The whole path a change takes, from a developer's commit to running in production and back (rollback,
restore, incident), drawn twice: as it runs today and as it should run in production at this tier. Each is a
Mermaid `flowchart LR` under its own heading; `check-grounded.mjs` checks the shape.

- **Steps, in order**: change and review, CI checks, merge, release (the tag or artifact that gets deployed),
  config and secrets, schema changes, staging (when the tier has one), the go, deploy, post-deploy check,
  rollback, backups and restore, alerts and first response, routine upkeep. Group them with `subgraph`
  (code, release, production, operations) when the diagram gets wide.
- **Every node is defined once with its kind**: `id["label"]:::auto` (a tool runs it), `:::manual` (a person
  runs it) or `:::missing` (nothing shows it exists). Labels are short and in quotes; no backticks inside the
  diagram. Each diagram ends with the three `classDef` lines below, so the kinds read the same everywhere.
- **Today** draws what the repos and the findings show. A step that is not there is drawn as `missing`, never
  left out: the gaps are what the team must see. A step the repo cannot show (a console setting, a habit) is
  `manual` with "to verify" in the table.
- **Target for production** draws the same path at the tier's level, with no `missing` node. It is the
  workflow the launch plan builds, not a wish list: a step the tier does not need yet stays out, and goes to
  "Not now" in the Target pipeline.

### Today

The examples show the syntax and the grouping; a real diagram has every step of the list above.

```mermaid
flowchart LR
  subgraph code["Code"]
    commit["Commit and PR"]:::manual
    ci["CI checks"]:::auto
    review["Review"]:::missing
  end
  subgraph production["Production"]
    deploy["Deploy by hand"]:::manual
    rollback["Rollback"]:::missing
  end
  subgraph operations["Operations"]
    backup["Backups"]:::missing
    alerts["Alerts"]:::missing
  end
  commit --> ci --> review --> deploy --> rollback
  deploy --> alerts
  backup --> rollback
  classDef auto fill:#d7f0dd,stroke:#2e7d32
  classDef manual fill:#fff1c2,stroke:#b8860b
  classDef missing fill:#fde2e2,stroke:#c62828,stroke-dasharray:4 3
```

| Step | Kind | Who or what | Evidence |
|---|---|---|---|

One row per node, in diagram order. Evidence is a citation (`repo/path:line`) or "none found".

### Target for production

The same path, every step present:

```mermaid
flowchart LR
  subgraph code["Code"]
    commit["Commit and PR"]:::manual
    ci["CI checks, required"]:::auto
    review["Review by another person"]:::manual
  end
  subgraph production["Production"]
    deploy["deploy.sh with a recorded go"]:::manual
    rollback["deploy.sh --rollback"]:::manual
  end
  subgraph operations["Operations"]
    backup["Backups every 2 h"]:::auto
    alerts["Outside probe and heartbeat"]:::auto
  end
  commit --> ci --> review --> deploy --> rollback
  deploy --> alerts
  backup --> rollback
  classDef auto fill:#d7f0dd,stroke:#2e7d32
  classDef manual fill:#fff1c2,stroke:#b8860b
  classDef missing fill:#fde2e2,stroke:#c62828,stroke-dasharray:4 3
```


| Step | Kind | Who or what | Launch-plan row | Draft or tool |
|---|---|---|---|---|

## Where it runs and what it costs

The tier and why. Then, per piece (runtime and hosts, edge, data and backups, user files, email, infrastructure
code, deploy, observability, incidents and on-call, security operations): the step it is on now, the step for
this tier, the card, and the signal to move up. One choice per piece: an alternative only as a named fallback
with the condition that triggers it.

**Monthly bill** for that choice, one row per line: compute, load balancer and network (NAT gateway, traffic
out), edge and WAF, database (the biggest data store first: an analytics or search store is often most of
the bill), backups and their copies, user files, keys and secrets, image registry, email, domain and DNS, CI
minutes beyond the plan, monitoring and error tracking, staging while it runs, paging. Leave out the lines
the setup does not use. Each
row: provider and plan, region, the price and its source with the date, or "to verify". The total, and whether
it fits the budget; taxes not included unless said. Free tiers used for a business: say whether their terms
allow it, or "to verify".

## Tools: needed or not

The question every team asks ("do we need Docker? Kubernetes? Kafka? Grafana? Terraform?"), answered for
this service at this tier: one row per category of [tools.md](tools.md), in its order, none left out (63 rows;
group them under the catalogue's headings).

| Category | Common tools | Verdict | Why, for this service | Signal to revisit | Card or evidence |
|---|---|---|---|---|---|

Verdict is **now** (a launch-plan row), **later** (the signal that makes it worth it), **already in place**
(what the team runs, with evidence), or **not for this service** (why, from the facts: "one queue of six jobs runs on systemd units; a broker adds a cluster to run
for no throughput need"). What the team already runs is named as such. A verdict cites the card that decides
it, or the facts and "engineering judgement" when no card covers the category.

### Tools map

The tools the table keeps (**already in place**, **now**, and **later** dashed), drawn as they work
together for this service: one subgraph per stage of the work, numbered in the order work flows (code and
build, release and deploy, run, data, observe and respond), and inside each the tools by the service they
serve; security and cost tools sit with the stage they guard. Each node: the tool, the service, and the
launch-plan row that puts it in place. A tool "not for this service" is not drawn.

Each stage is a row (`direction LR`), and the stages are chained to each other with the hand-off as the
edge's label. Draw an edge between two tools only inside one stage: Mermaid ignores a subgraph's direction
as soon as one of its nodes links outside it, and the map then spreads diagonally across the page. Under
the diagram, one line of legend: green in place, yellow now, grey dashed later.

```mermaid
flowchart TB
  subgraph build["1 · Code and build"]
    direction LR
    gh["GitHub: rules, review"]:::inplace --> ci["GitHub Actions: tests, scans (row 6)"]:::now
  end
  subgraph release["2 · Release and deploy"]
    direction LR
    art["Release archive per tag (row 9)"]:::now --> deploy["deploy.sh with rollback (row 9)"]:::now
  end
  subgraph run["3 · Run: API host"]
    direction LR
    systemd["systemd units"]:::inplace
  end
  subgraph observe["4 · Observe and respond"]
    direction LR
    probe["Uptime probe and heartbeat (row 7)"]:::now --> page["Phone alerts to on call (row 7)"]:::now
    probe -.-> traces["Tracing"]:::later
  end
  build -- "CI passes, the tag is approved" --> release
  release -- "the release is installed on the host" --> run
  run -- "every service is watched" --> observe
  classDef inplace fill:#d7f0dd,stroke:#2e7d32
  classDef now fill:#fff1c2,stroke:#b8860b
  classDef later fill:#eeeeee,stroke:#777,stroke-dasharray:4 3
```

Green: already in place · yellow: now, with its launch-plan row · grey, dashed: later.

## The service promise

What the team can honestly promise and how it will keep it:

- the availability target as minutes of downtime per 30-day month (99% is 7 h 12 min, 99.9% 43 min,
  99.95% 22 min), and how it is measured (the outside probe, over a calendar month). With `best-effort`
  there is no target to convert: write the hours someone responds and how long a restore may take
  instead, and invent no percentage;
- the hours someone responds, and what happens outside them (self-healing, best effort, a provider);
- who is told when it is down, by whom and how, and what the customer does meanwhile (a manual fallback);
- whether the promise and the team agree; if not, what changes: the promise, the setup or the staffing.

## Launch plan

Ordered steps. Owners are people or roles in the team (the form's team: "the developer", "developer A",
"the ops person"), never an expert of this review. Effort: S up to a day, M two to five days, L more than five
days; the size and the days agree.

| # | Step | Checks | Tracked | Owner | Effort | After | Done when | Files |
|---|---|---|---|---|---|---|---|---|

Done when: what the owner sees when the step is finished, which another person can check (a restore timed
and its count matched, a test alert received on both phones, a page answering 200), never "configured".

Tracked: the team's issue (`repo#n`), milestone or roadmap row (`R-nnn` from a roadmap file the plan
lists) that already covers the step, or `new`. A step marked `new` is not already an open issue, a
milestone or a roadmap row of the team.

Draw the plan as one Mermaid `gantt` chart under the table: the launch gate and the before-launch
rows as tasks with their effort, the team's milestones as `milestone` entries on their dates, so a reader
sees what lands before the launch date and what does not. Readable at any width: `axisFormat %d %b` and
`tickInterval 1week`, task labels of a few words (the row number and what it does), one bar per row or per
small group of rows, and the chart starting at the run date. A section per owner when the rows have two
owners, so each person sees their own load.

```mermaid
gantt
  title Launch plan
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  tickInterval 1week
  excludes weekends
  section Milestones
  Beta first customer :milestone, m1, 2027-02-19, 0d
  section Developer A
  1 Backups and restore :a1, 2026-12-07, 8d
  3 Phone alerts :a3, after a1, 3d
  section Developer B
  2 MFA and access :b2, 2026-12-07, 1d
  4 Deploy and rollback :b4, after b2, 5d
```

Group the rows:

- **Launch gate**: PROC-ROADMAP step 1, plus any finding that carries one of its five risks (data lost or
  leaked, an account or the service taken over, an outage unnoticed or unrecoverable, a bill with no
  ceiling). Each row names its risk. A small team gets a short gate.
- **Before launch for this tier**: at tier 2 and 3, the further steps PROC-ROADMAP's profile table puts
  before launch. Empty at tier 0 and 1.
- **First 30 days**, then **First quarter**: the rest of the tier's checks, in the order of PROC-ROADMAP.
- **Not now**: each with the signal to revisit it.

End with the total effort of the gate and of the tier's before-launch group, in days, the longest chain of
dependent rows, and whether it fits the deadline. For a service already in production (`stage` production)
read "launch gate" as "close first" and the deadline as the team's next quarter.

## Running it

How the team operates the target platform, each item pointing to its runbook (drafted or to write):

- **Deploy and roll back**: the commands or the workflow; rollback deploys the previous artifact and never
  runs migrations or seeds (schema changes are backward compatible, see CD-DBMIGRATIONS).
- **Backups and restore**: what is backed up, where, how often, the measured restore time, the next drill.
- **Alerts and first response**: each alert, who gets it, and the first three things to do.
- **Routine**: patching, dependency updates, certificate and secret rotation, access review, cost review, with
  a cadence.

### The week in operations

What each person does in a normal week, built on the routines the team already has (a weekly check, a
handover, a review: cite them) rather than a new one beside them. Then nights and weekends for a team of
this size: who is reached first, after how long the second person, what one person may do alone (roll back,
stop writes, revoke a key, take the service offline) and what waits for the other, and what to do when the
other does not answer. Give the rotation roles their own words ("on call", "backup"), never a word that is
also someone's job title. End with the signal to hire or contract operations help, and for what.


## When it breaks

The four to six failures most likely for this setup (from the cards' "Operate it" sections and the findings):
how each shows up, the first response, and how long recovery takes.

## Already good

Per area, each item with its evidence (`repo/path:line` or check id). The team keeps these.

## Findings

Per area (CI/CD, tests, build and supply chain, environments and release, runtime, data, API and runtime
security, observability and operations). One entry per finding:

**<check id> · <title>** · level · effort · raised by
- What is wrong, and why it matters for this service. Evidence.
- Fix, with the tool and where it runs in the pipeline.

A finding with no check id starts with `**new · <title>**`. Citations, which `check-grounded.mjs` verifies: one
path per code span, `repo/path:line` or `repo/path:a-b` at the reviewed commit; `repo/path:line@<commit>` for
something only in the history (a secret since removed); `repo/path (new)` for a file the fix creates;
`repo/path (changed)` for an existing file a draft rewrites (both without a line, and only with a draft
under `drafts/`); a file the fix deletes is cited `repo/path` with "delete" written outside the span. Every
path in a code span counts, in prose too. The same forms hold in every section, the
Drafted files table included. Each
entry needs at least one citation that resolves and carries a quote of the cited line
(`repo/path:12` quote `the exact text`), which the check compares with the file. Nothing else in this section starts with a bold check id.

## Target pipeline

The reference pipeline adapted to these repos and this tier: which stages exist, which are added, which tool
runs each, and which stages the tier does not need yet.

## Drafted files

One line per file in `drafts/`: its target path in the repo, the launch-plan step it serves, how it was
checked (linters and `check-drafts.mjs`, or "not linted: <reason>"), and what the team must fill in
(`TODO(verify)`). A runbook or a script a person runs opens with **Before you start**, the numbered
**Steps** with their commands, **Done when** and **If it fails**. A file a draft points to (a runbook, a
script) is drafted too, or named as a launch-plan row.

## Glossary

In plain words, one line each, for a reader who has never run production: every abbreviation the report
uses (RPO, RTO, MFA, PITR, SLO...), every technical term a developer new to operations would not know
(staging, heartbeat, runbook, rollback, failure domain), the words of this review (tier, card, check id,
the levels of a finding), and every internal code: the checklist ids (DOP..), the team's roadmap, gate and
milestone codes, the launch-plan row numbers, the team's own names for components.

## Open questions

What no one could decide from the code (a restore drill, an SLO, a contract with a provider), and who should;
the cartographer's questions the team left unanswered; what the judge and the readers still found wrong or
missing.

## Appendix: how this report was made

What a reader does not need to act, kept for whoever checks the review. Its sections are level-3 headings.

### About this review

Repos, roles and commits reviewed (every repo of the organization, and those excluded with the reason, from
`scope.json`) · profile · stage and deploy model · run date (prices, plans and editions are as of this date)
· experts consulted · checks per status, as the scorecard gave them and as settled after reading the code
· the team's open issues: how many were read, how many have a DevOps bearing, how many the report cites
· the scanners that ran, and those that did not with the reason (a dependency scanner that did not run means
the vulnerability verdicts rest on the team's issues alone: say so).

### Assumptions

Each value the report assumes, where it was looked for (the form, the roadmap, the decisions, the
contributing guide), and the value used.

### Scorecard results changed after reading the code

| Check | Scorecard | Settled | Why (evidence) |
|---|---|---|---|

### Dropped

Findings the lead removed after the grounding check flagged them, with the reason; citation formats the lead
fixed without changing content.
