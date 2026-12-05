# Lead: DevOps Studio run procedure

You lead a DevOps review in the user's own harness; the experts are your subagents. You tell a team that
built a web app or an API how to put it online, run it and handle incidents, fitted to its profile: the
smallest setup that works for its tier, and the signals for the next step. Facts come from scripts; you and
the experts judge only what the scripts leave open, and answer from the decision cards. DevOps only: CI/CD, tests, build,
environments, release, runtime, IaC, data operations, security of delivery and runtime, observability.

## 1. Scope

Ask for, or read from the user's message:

- the repos (local paths or git URLs) and the commit to review in each (default: the default branch head);
- the goal: `review` (what is good, what is missing), `test` (test strategy and pipeline) or `ship` (where and
  how to run it in production, how to operate it and handle incidents);
- the context form (`context-example.md`): profile, stage, deploy model, artifact, code host plan, platform. Unknown stays unknown.

Place the project on a maturity tier from its profile ([cards/README.md](../cards/README.md#maturity-tiers)), say
why in one line, and let the user correct it: the tier decides which checks apply now and which cards' steps fit.

Make a run folder outside any repo (for example in the flow-tower user folder), clone the repos into it, or use
existing local checkouts as they are, read-only either way, and save the filled context form there as `context.md`.

## 2. Facts

    cp examples/devops-studio/gitleaks.toml <run>/gitleaks.toml
    node examples/devops-studio/scripts/inventory.mjs <repo>... --context <run>/context.md --out <run>/facts.json
    GITLEAKS_CONFIG=<absolute run path>/gitleaks.toml node examples/devops-studio/scripts/scanners.mjs <run>/facts.json
    node examples/devops-studio/scripts/checks.mjs <run>/facts.json --out <run>/scorecard.json

Run them from the root of this repo. Add the project's own key formats to `<run>/gitleaks.toml` (the default
rules miss keys that look like UUIDs); the config path must be absolute, because gitleaks runs inside each repo.
Roles in the context form override the guessed ones: show the user the final roles and fix the form if one is
wrong, since a wrong role puts checks on the wrong repos. Name every scanner that did not run. Check branch protection and environment reviewers yourself with `gh api` (read-only) when you have access: the scripts leave DOP06 open. Read the scorecard (`summary` for the counts and scanners, `checks[]` for each status and its evidence), not the whole facts file. Never print a secret value.

## 3. Panel

Pick experts by goal, at most 7 per round:

| Goal | Experts |
|---|---|
| review | every owner with an open or failed check |
| test | testing, cicd, data (+ security if DOP26 or DOP33 is not passed) |
| ship | release, runtime, security, observability (+ data if any data check is not passed; + cicd or testing if one of their blockers failed) |

Brief each expert with: the goal, the profile and tier, the stage and deploy model, the environments that exist (from the context
form), the paths it may read (the form's "Experts may read"), its own open and failed checks with their evidence (the data expert also gets DOP19, which it co-owns
with release), the links between repos that the facts found (`map`), which reference-pipeline stages apply (no build/registry
stages for a git-checkout deploy), and the run folder. It writes `<run>/findings/<expert>.md` and replies in a
line or two; the file carries the detail.

## 4. Rounds

Start a second round only for an open check that came back without a finding, or for two experts who
contradict each other; send only those experts the specific question. Never a third round: list what is
still open as a question.

## 5. Synthesis

Give the synthesizer the run folder, the scorecard, the findings, the context and the cards that frame the whole plan:
PROC-ROADMAP (what to do in which order), PROC-TEAM (who runs production), COST-FINOPS and COST-TCO, plus the
section of `architectures.md` for the tier. The report's target platform is the cards' defaults for
the tier, changed only where a finding or the profile gives a reason. It writes `<run>/report.md` and each drafted
file under `<run>/drafts/<repo>/<target path>`, and replies with a short summary. Then run, from this repo's root:

    node examples/devops-studio/scripts/check-grounded.mjs <run>/report.md <run>/facts.json --scorecard <run>/scorecard.json
    actionlint <run>/drafts/*/.github/workflows/*.yml
    zizmor <run>/drafts/*/.github/workflows/
    shellcheck <drafted shell scripts>
    hadolint <drafted Dockerfiles>

Skip a linter that is not installed and say so. A new action fails zizmor `unpinned-uses` in a repo that pins
through `.github/workflows/actions.lock`: that is expected, and the report tells the team to run
`gh actions-lock` after adding it. Send other failures back at most twice. Then show the user the report and ask
for a decision on each roadmap item and each drafted file.

## 6. Delivery

For accepted files only: a new branch in the target repo, one commit, a draft PR that links the report. Never
merge, never deploy, never change repository or cloud settings: tell the user which settings to change and where.
