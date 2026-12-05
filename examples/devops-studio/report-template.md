# Production readiness: <service>

Repos, roles and commits reviewed · goal · profile and tier · stage and deploy model · date · experts consulted · checks per status.

## Summary

Three to five sentences: can this go to production, what blocks it, what is already solid.

## Already good

Per area, each item with its evidence (`repo/path:line` or check id). The team keeps these.

## Findings

Per area (CI/CD, tests, build and supply chain, environments and release, runtime, data, API and runtime
security, observability and operations). One entry per finding:

**<check id> · <title>** · level · effort · raised by
- What is wrong, and why it matters for this service. Evidence.
- Fix, with the tool and where it runs in the pipeline.

Citations, which `check-grounded.mjs` verifies: one path per code span, `repo/path:line` or `repo/path:a-b` at
the reviewed commit; `repo/path:line@<commit>` for something only in the history (a secret since removed);
`repo/path (new)` for a file the fix creates. Each entry needs at least one citation that resolves.

## Target platform

The tier and why. Then, per piece (runtime and hosts, edge, data, infrastructure code, deploy, observability,
incidents and on-call, security operations): the current step, the target step for this tier, the card, and
the signal to move up. A short "not now" list names what the tier does not need yet. Monthly cost range,
illustrative.

## Target pipeline

The reference pipeline adapted to these repos and this tier: which stages exist, which are added, which tool
runs each, and which stages the tier does not need yet.

## Roadmap

| Phase | Item | Check | Tool | Effort | Owner | Files |
|---|---|---|---|---|---|---|
| Before production | | | | | | |
| First 30 days | | | | | | |
| Later | | | | | | |

## Drafted files

One line per file in `drafts/`: its target path in the repo, the roadmap item it serves, and what the team
must fill in (`TODO(verify)`).

## Open questions

What no one could decide from the code (a restore drill, an SLO, a contract with a provider), and who should.

## Dropped

Findings the lead removed after the grounding check flagged them, with the reason.
