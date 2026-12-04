# Context (example)

The facts the code cannot give. Copy this file next to your run and fill it; leave `unknown` where you do not know.

- **Service**: a payments-status API for partner banks (illustrative).
- **Repos**: `api` (Node.js, Express), `worker` (Node.js, queue consumer), `infra` (Terraform, Helm).
- **Goal**: ship. First production release planned; staging exists but is updated by hand.
- **Platform**: Kubernetes on an EU cloud region; MongoDB as a managed replica set.
- **Regulatory frame**: DORA (the customers are EU financial entities; we are an ICT third-party provider); GDPR. PCI DSS: unknown, no card numbers stored as far as we know.
- **Data classes**: account identifiers and transaction references (confidential, personal data).
- **Team**: 3 developers, no dedicated operations person; on-call: none yet.
- **Constraints**: GitHub Actions; no budget for commercial scanners.
- **Experts may read**: `src/**`, `test/**`, `.github/**`, `Dockerfile*`, `infra/**`; not `fixtures/real/**`.
