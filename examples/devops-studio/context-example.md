# Context (example)

The facts the code cannot give. Copy this file next to your run and fill it; leave `unknown` where you do not know.
The values below are illustrative.

- **Service**: a payments-status API for partner banks.
- **Repos and roles**: `api` (service), `worker` (service), `infra` (iac), `ops` (ops). Roles in parentheses, comma-separated, nothing else inside them (a note there is read as a role).
- **Goal**: ship.
- **Profile**:
  - org: startup · team: 3 developers, ops: 0 · budget: <1k per month
  - load: small (a few partner banks, under 50 req/s) · availability: 99.9% (in the partner contract)
  - data: sensitive (financial)
  - deadline: months · skills: Linux, Node.js, some Terraform · cloud: an EU provider, lock-in: avoid
- **Tier** (from the profile; the lead confirms it): 3, because the partner contract asks for recorded changes and tested
  recovery targets, although the team is a startup.
- **Stage**: pre-production (nothing real in production yet; first customer planned).
- **Deploy model**: manual (a person runs the deploy from a runbook); no deploy from CI.
- **Artifact**: commit (the hosts run a git checkout under a process supervisor).
- **Code host plan**: GitHub Free organization, private repos (no branch protection, no environment reviewers, no code scanning). Unknown is fine: the checks then ask.
- **Environments**: one shared dev database; staging created on demand from `infra`; production not created yet.
- **Platform**: Linux VMs on an EU cloud, pm2 and systemd; MongoDB as a managed cluster.
- **Deploy path in use**: the runbook in `ops` (the repos also hold an unused Kubernetes example; leave it out).
- **Host owner** (who patches and rebuilds a server the team runs): one named developer; `none` if nobody takes it.
- **Recovery targets**: RPO 1 hour, RTO 4 hours (from the partner contract); `unknown` is fine.
- **Data classes**: account identifiers and transaction references (confidential, personal data).
- **Team**: 3 developers, no dedicated operations person; on-call: none yet.
- **Constraints**: GitHub Actions; no budget for commercial scanners.
- **Experts may read**: everything in the repos except `fixtures/real/**`.

The lead writes a correction (a claim the code contradicts) on a line of its own under the field, never on
the field's line, then runs the scripts again.
