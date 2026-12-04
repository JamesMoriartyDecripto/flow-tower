# Production readiness: <service>

Repos and commits reviewed · goal · date · experts consulted · checks passed / failed / open.

## Summary

Three to five sentences: can this go to production, what blocks it, what is already solid.

## Already good

Per area, each item with its evidence (`repo/path:line` or check id). The team keeps these.

## Findings

Per area (CI/CD, tests, build and supply chain, environments and release, MongoDB, API security,
observability and operations, compliance). One entry per finding:

- **<check id> · <title>** · level · effort · raised by
- What is wrong, and why it matters for this service. Evidence.
- Fix, with the tool and where it runs in the pipeline.

## Target pipeline

The reference pipeline adapted to these repos: which stages exist, which are added, which tool runs each.

## Roadmap

| Phase | Item | Check | Tool | Effort | Files |
|---|---|---|---|---|---|
| Before production | | | | | |
| First 30 days | | | | | |
| Later | | | | | |

## Open questions

What no one could decide from the code (a restore drill, an SLO, a contract with a provider), and who should.

## Dropped

Findings the grounding check removed, with the reason.
