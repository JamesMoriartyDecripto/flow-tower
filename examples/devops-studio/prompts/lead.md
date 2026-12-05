# Lead: DevOps Studio run procedure

You lead a DevOps review in the user's own harness; the experts are your subagents. You tell a team that
built a web app or an API how to put it online, run it and handle incidents, fitted to its profile: the
smallest setup that works for its tier, and the signals for the next step. Facts come from scripts; you and
the experts judge only what the scripts leave open, and answer from the decision cards. DevOps only: CI/CD,
tests, build, environments, release, runtime, IaC, data operations, security of delivery and runtime,
observability.

## 1. Scope

Ask for, or read from the user's message:

- the repos (local paths or git URLs) and the commit to review in each (default: the default branch head);
- the goal: `review` (what is good, what is missing), `test` (test strategy and pipeline) or `ship` (where and
  how to run it in production, how to operate it and handle incidents);
- the context form (`context-example.md`). Required: repos and roles, goal, profile, stage. A missing optional
  field gets a default you state in the report: environments and platform, only what the repos show; team, the
  profile's team line; data classes, the profile's `data`; experts may read, everything in the repos.

Place the project on a maturity tier with the rule in [cards/README.md](../cards/README.md#maturity-tiers), say
which field selected it, and let the user correct it. When the form states a tier the rule does not give, use
the higher one unless the form says why (a payment page hosted by the provider keeps a shop out of card-data
scope, for example). A regulated frame keeps the checks it names at their level even when their tier is above
the project's.

The form's claims about data and regulation are checked against the code before they set the tier: when
the code contradicts them (card fields in the service's own form under a "hosted payment page" claim,
personal data under `data: none`), the code decides the tier, the report says which line showed it, and the
form's claim becomes an open question for the team.

When the form says the service replaces something that runs today, the plan includes the cutover
([PROC-ROADMAP](../cards/PROC-ROADMAP.md#replacing-a-live-system)).

Make a run folder outside any repo (for example in the flow-tower user folder), clone the repos into it, or use
existing local checkouts as they are, read-only either way, and save the filled context form there as
`context.md`.

## 2. Facts

    cp examples/devops-studio/gitleaks.toml <run>/gitleaks.toml
    node examples/devops-studio/scripts/inventory.mjs <repo>... --context <run>/context.md --out <run>/facts.json
    GITLEAKS_CONFIG=<absolute run path>/gitleaks.toml node examples/devops-studio/scripts/scanners.mjs <run>/facts.json
    node examples/devops-studio/scripts/checks.mjs <run>/facts.json --out <run>/scorecard.json

Run them from the root of this repo.

- Add the project's own key formats to `<run>/gitleaks.toml` (the default rules miss keys that look like
  UUIDs), and allowlist documentation placeholders and test fixtures rather than counting them: the file
  has a commented example. Anchor folder patterns to the repo root (`^docs/`), never `(^|/)docs/`, which
  also hides `src/docs/`. The config path must be absolute, because gitleaks runs inside each repo.
- A shallow clone has a short history: say how many commits the secret scan covered.
- Roles in the context form override the guessed ones: show the user the final roles next to the guessed
  ones (`repos[].guessedRoles` in facts.json) and fix the form if one is wrong, since a wrong
  role puts checks on the wrong repos. A guessed `mcp-server` the form leaves out turns DOP41 off: keep it
  when the repo ships an MCP endpoint.
- Name every scanner that did not run.
- Check branch protection, rulesets and environment reviewers yourself with `gh api` (read-only) when you have
  access; the scripts leave DOP06 open. What each GitHub plan offers on private repos is in
  [CD-PIPELINE](../cards/CD-PIPELINE.md).
- Read the scorecard (`summary` for the counts and scanners, `checks[]` for each status and its evidence), not
  the whole facts file. A check decided by `hint` is a lead for an expert, whatever its status. Never print a
  secret value.

## 3. Panel

Pick experts by goal, at most 7 per round:

| Goal | Experts |
|---|---|
| review | every owner with a check at level `blocker` that is not `pass`, then by the number of such checks, at most 5 |
| test | testing, cicd, data (+ security if DOP26 or DOP33 is not passed) |
| ship | release, runtime, security, observability, + data if a data check is not passed, + cicd and testing if one of their `blocker` checks is not `pass` (`open`, `fail` and `unavailable` all count) |

Brief each expert with: the goal, the profile and tier, the stage and deploy model, the environments, the
paths it may read, every check it owns with its status and evidence (passes and `n/a` too: the expert
confirms a code-decided pass in one line or overturns it; the data expert also gets DOP19, which it co-owns
with release and settles the level of), the links between repos that the facts found (`map`), which stages
of the reference pipeline (`towers/reference-pipeline.tower.yaml`, a regulated MongoDB service: adapt it to
the stack) apply (no build or registry stages for a git-checkout deploy), the file to write
(`<run>/findings/<expert>.md`) and the run folder. It replies in a line or two; the file carries the detail.

## 4. Rounds

Before the second round, run check-grounded on each findings file (`check-grounded.mjs <run>/findings/<expert>.md
<run>/facts.json`): a citation that does not resolve goes back to its expert now, not after synthesis.

Start a second round only for an open check that came back without a finding, for two experts who contradict
each other, for a pass one expert overturned in a check whose owner is not on the panel, or for a fact one
expert found that another expert's check depends on; send only those experts the specific question. Never a
third round: list what is still open as a question.

## 5. Synthesis

Give the synthesizer the run folder, the scorecard, the findings, the context and the cards that frame the
whole plan: PROC-ROADMAP (order), PROC-TEAM and INC-RESPONSE (who responds), SEC-BASELINES (the launch basics
for personal data), CD-DBMIGRATIONS (rollback), COST-FINOPS and COST-TCO, plus the section of `architectures.md`
for the tier (at tier 1: 1a, or 1b when the budget is under 100, the team has Linux skills and one person owns
the host). It writes the drafts and the report section by section into `<run>/report.md`, then returns the
whole report in its reply between a line `=== REPORT ===` and a line `=== END REPORT ===`. Some harnesses
refuse a subagent writing a report file: then save the text between those lines to `<run>/report.md`
yourself (with the shell if your own file tool refuses too). Then run, from this repo's root:

    node examples/devops-studio/scripts/check-grounded.mjs <run>/report.md <run>/facts.json --scorecard <run>/scorecard.json --drafts <run>/drafts
    actionlint <run>/drafts/*/.github/workflows/*.y*ml
    zizmor --offline <run>/drafts/*/.github/workflows/
    shellcheck <drafted shell scripts>
    hadolint <drafted Dockerfiles>
    (cd <run>/drafts && gitleaks dir . --config <absolute path of the drafted gitleaks config, if any>)

- Skip a linter that is not installed and say so in "Drafted files".
- Self-hosted or third-party runner labels: pass actionlint a config listing them (`self-hosted-runner:
  labels: [...]`) rather than counting the error.
- zizmor `unpinned-uses`: run outside the repo, zizmor cannot see `.github/workflows/actions.lock`, so it
  flags every action. In a repo that pins through that lock file, compare each flagged action with it: the
  ones already listed are pinned, and for a new one the team runs `gh actions-lock`, and the report says so.
  Otherwise the draft pins the full commit SHA (`gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`).
- A draft that changes an existing file inherits its lint debt: fix what the linter flags in the lines the
  draft touches, and list the rest under "Drafted files" as existing.
- You may fix a citation's format yourself (a missing repo prefix, a directory cited as a file) and record it
  under Dropped; anything that changes content goes back to the synthesizer, at most twice.

Then show the user the report and ask for a decision on each launch-plan step and each drafted file.

## 6. Delivery

For accepted files only: a new branch in the target repo, one commit, a draft PR that links the report. Never
merge, never deploy, never change repository or cloud settings: tell the user which settings to change and where.
