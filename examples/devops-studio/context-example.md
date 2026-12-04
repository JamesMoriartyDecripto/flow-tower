# Context (example)

The facts the code cannot give. Copy this file next to your run and fill it; leave `unknown` where you do not know.
The values below are illustrative.

- **Service**: a payments-status API for partner banks.
- **Repos and roles**: `api` (service), `worker` (service), `infra` (iac), `ops` (ops). Roles in parentheses, comma-separated.
- **Goal**: ship.
- **Stage**: pre-production (nothing real in production yet; first customer planned).
- **Deploy model**: manual (a person runs the deploy from a runbook); no deploy from CI.
- **Artifact**: commit (the hosts run a git checkout under a process supervisor).
- **Code host plan**: GitHub Free organization, private repos (no branch protection, no environment reviewers, no code scanning). Unknown is fine: the checks then ask.
- **Environments**: one shared dev database; staging created on demand from `infra`; production not created yet.
- **Platform**: Linux VMs on an EU cloud, pm2 and systemd; MongoDB as a managed cluster.
- **Data classes**: account identifiers and transaction references (confidential, personal data).
- **Team**: 3 developers, no dedicated operations person; on-call: none yet.
- **Constraints**: GitHub Actions; no budget for commercial scanners.
- **Experts may read**: everything in the repos except `fixtures/real/**`.
