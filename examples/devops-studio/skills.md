# Skills, CLIs and MCP servers per expert

The studio reuses tools that already exist. None of them is copied into this repo: each is installed into
your harness at a pinned release. Researched on 2026-12-04 from each project's repo, docs and the
[official MCP registry](https://registry.modelcontextprotocol.io).

A review that only reads repos needs **no MCP server**. The scanners run as CLIs inside `scanners.mjs`,
and the experts read their findings. An MCP server is worth adding only when you give the review a live
staging system, and then only in its read-only mode.

## Skills

Install with [`npx skills add`](https://github.com/vercel-labs/skills), which works for Claude Code, Codex
and Pi, or through the vendor's Claude Code plugin. Pin a release tag, or a commit for repos without
releases, and read a skill before installing it: a skill is instructions your agent will follow.

| Expert | Skill | Publisher | License | Pin | Why |
|---|---|---|---|---|---|
| data | [mongodb-schema-design](https://github.com/mongodb/agent-skills/tree/main/skills/mongodb-schema-design) | MongoDB | Apache-2.0 | v1.2.1 | Schema patterns and anti-patterns (unbounded arrays, embed or reference) |
| data | [mongodb-query-optimizer](https://github.com/mongodb/agent-skills/tree/main/skills/mongodb-query-optimizer) | MongoDB | Apache-2.0 | v1.2.1 | Indexes for the API's queries (DOP23) |
| data | [mongodb-connection](https://github.com/mongodb/agent-skills/tree/main/skills/mongodb-connection) | MongoDB | Apache-2.0 | v1.2.1 | Client configuration: pools, timeouts, per driver (DOP21, DOP24) |
| runtime, synthesizer | [docker-build-strategies](https://github.com/docker/skills/tree/main/skills/docker-build-strategies) | Docker | Apache-2.0 | v0.3.1 | Multi-stage, non-root, caching, image size (DOP11) |
| runtime | [terraform-style-guide](https://github.com/hashicorp/agent-skills/tree/main/plugins/terraform/skills/terraform-style-guide) | HashiCorp | MPL-2.0 | v1.0.0 | Only when the repos hold Terraform |
| testing, synthesizer | [k6](https://github.com/grafana/skills/tree/main/skills/grafana-k6/k6) | Grafana Labs | Apache-2.0 | a commit | Writing and reviewing k6 scripts with thresholds (DOP32) |
| security | [security-review](https://github.com/getsentry/skills/tree/main/skills/security-review) | Sentry | Apache-2.0 | a commit | Code review for authentication, per-object authorization and injection (DOP26) |
| security | [sarif-parsing](https://github.com/trailofbits/skills/tree/main/plugins/static-analysis/skills/sarif-parsing) | Trail of Bits | CC-BY-SA-4.0 | a commit | Reading and merging SARIF from semgrep, checkov and zizmor |

Optional, when the condition holds:

- **cicd**: Sentry's [gha-security-review](https://github.com/getsentry/skills/tree/main/skills/gha-security-review)
  to triage zizmor findings. Use Trail of Bits'
  [agentic-actions-auditor](https://github.com/trailofbits/skills/tree/main/plugins/agentic-actions-auditor)
  when a workflow runs an AI agent on untrusted input.
- **security**: Trail of Bits' [supply-chain-risk-auditor](https://github.com/trailofbits/skills/tree/main/plugins/supply-chain-risk-auditor)
  looks beyond known CVEs. It lists `Write` among its tools, so deny writes in the expert's permissions.
- **observability**: Grafana's [opentelemetry, alerting and PromQL skills](https://github.com/grafana/skills/tree/main/skills/grafana-core),
  when alert rules or SLOs live in the repo.
- **compliance**: no vendor publishes one. The best maintained community pack is
  [Claude-Skills-Governance-Risk-and-Compliance](https://github.com/Sushegaad/Claude-Skills-Governance-Risk-and-Compliance)
  (MIT; DORA, GDPR, PCI). Check every article it cites against EUR-Lex before it goes into a report.

The experts have only `Read`, `Grep` and `Glob`. Some skills list `Bash` among their tools. Under this
studio they work from the scanner findings in `facts.json`, not by running tools themselves.

## CLIs

`scanners.mjs` runs each one that is installed and records the missing ones. All are open source and
work offline, apart from vulnerability databases and schema downloads.

| CLI | Checks | Used by |
|---|---|---|
| [gitleaks](https://github.com/gitleaks/gitleaks) | secrets in the repo and its history (DOP12) | security |
| [osv-scanner](https://google.github.io/osv-scanner/) | known vulnerabilities in dependencies (DOP13) | security |
| [hadolint](https://github.com/hadolint/hadolint) | Dockerfiles (DOP11) | runtime |
| [actionlint](https://github.com/rhysd/actionlint) | workflow syntax and types | cicd |
| [zizmor](https://github.com/zizmorcore/zizmor) | workflow security: unpinned actions, permissions, injection (DOP03, DOP04) | cicd |
| [checkov](https://github.com/bridgecrewio/checkov) | IaC, Kubernetes and Dockerfile misconfiguration (DOP20) | runtime |
| [semgrep](https://github.com/semgrep/semgrep) | static analysis (DOP15) | security |
| [kubeconform](https://github.com/yannh/kubeconform), `terraform validate` | drafted manifests and IaC | synthesizer |

Use the semgrep CLI with open rules. Semgrep's own skills are under the Semgrep Rules License, which is
not OSI-approved: use them for your own review, but do not copy them into a repo.

## MCP servers (optional, read-only)

| Server | When | Read-only setting |
|---|---|---|
| [MongoDB MCP](https://github.com/mongodb-js/mongodb-mcp-server) | you give a staging connection string | `--readOnly` (or `MDB_MCP_READ_ONLY=true`), a read-only database user, `--telemetry disabled` |
| [Grafana MCP](https://github.com/grafana/mcp-grafana) | the team runs Grafana | `--disable-write`, with a Viewer service-account token |
| [Terraform MCP](https://github.com/hashicorp/terraform-mcp-server) | to check that pinned providers and modules are current | keep the default `registry` toolset; no HCP token |
| [GitHub MCP](https://github.com/github/github-mcp-server) | your harness denies `Bash`, so `gh api` is unavailable | `--read-only`, or the remote URL ending in `/readonly` |

Skipped:

- **The Semgrep MCP repo**: archived, now inside the CLI.
- **osv-scanner's MCP mode**: experimental, and it has a write tool.
- **trivy-mcp**: no release in a year, and duplicates the CLI.
- **k6 MCP and ZAP MCP**: they generate load or run scans against a live system, which an expert must not
  do.
- **Commercial scanners' MCP servers**: they need a paid account and duplicate the open-source CLIs.
- **A Kubernetes MCP for a repo review**: no live cluster is needed. With a view-only account on staging,
  [Red Hat's server](https://github.com/containers/kubernetes-mcp-server) has a `read_only` setting in its
  config file.
