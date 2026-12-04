# IAC-TOOLS · How do we describe our infrastructure, and with which tool?

- **Area**: iac
- **Owner**: runtime
- **Related checks**: DOP20, DOP02, DOP17, DOP42
- **Last checked**: 2026-12-04

## Short answer
One server or one PaaS app: a short `README` runbook plus a `cloud-init.yaml` (or a provisioning script) in the
repo is enough; nothing is created by clicking without being written down. As soon as there are two environments
(staging and production, DOP17), more than a handful of cloud resources, or a second person changing them, move
the cloud resources to **OpenTofu or Terraform** and the inside of the hosts to cloud-init or Ansible
([IAC-HOSTS](IAC-HOSTS.md)). Pick Pulumi only when the team will not learn HCL and wants a general-purpose language; pick
Bicep or AWS CDK only when `lock-in: fine` and the team lives in one cloud. What changes the answer: `skills`
(use the tool the team already runs well) and `cloud` plus `lock-in`.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Console clicks written down: a runbook listing every resource, its settings and why | one PaaS app or one VM, tier 0, `deadline: days` | 0 | anyone; the runbook is the skill | an hour |
| 2 | Bootstrap scripts: `cloud-init.yaml`, a provider CLI script (`hcloud`, `doctl`, `aws`), `docker-compose.yml` in the repo | one or two hosts, no second environment yet | 0 | Linux, shell | a day |
| 3 | Configuration management: Ansible playbooks for what runs inside hosts (packages, users, units, proxy) | several long-lived hosts, on-premises or VPS | 0 (open source); Red Hat Ansible Automation Platform is a paid subscription, price to verify | Linux, YAML, SSH | days |
| 4 | Declarative provisioning: **OpenTofu** (MPL 2.0) or **Terraform** (BSL 1.1) for cloud resources, DNS, buckets, databases | two environments, a cloud with an API, more than ~10 resources, or 2+ people changing infra | 0 with a self-managed backend; HCP Terraform free up to 500 managed resources | HCL, the cloud's IAM model; one person who owns it | 1-2 weeks for an existing setup (import) |
| 4b | **Pulumi** (Apache 2.0): same model in TypeScript, Python, Go, C#, Java | developers who will not learn HCL, need loops and tests in a real language | 0 self-managed; Pulumi Cloud Essentials from $40/month (500 resources included) | a general-purpose language plus the cloud | 1-2 weeks |
| 4c | Cloud-native: **Bicep** (Azure, no state file) or **AWS CDK** (synthesises CloudFormation) | one cloud for good, `lock-in: fine`, team already in that ecosystem | 0 (the tools are free) | the cloud's resource model | days |
| 5 | Platform layer: modules registry, policy as code, plan in PRs, drift detection, self-service (TACOS: HCP Terraform, Spacelift, env0, Scalr; or Atlantis self-hosted) | tier 2-3, several teams, audited change | from free tiers to enterprise contracts (to verify per vendor) | a platform owner (often 0.5-1 FTE, illustrative) | weeks to months |

Steps 3 and 4 are complementary, not alternatives: OpenTofu/Terraform creates the machines, Ansible or
cloud-init configures their inside. Do not use Ansible to create cloud resources at scale, nor Terraform
`remote-exec` provisioners as configuration management.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 or 2 | the cost of IaC is higher than the cost of re-clicking one app; write it down so it is recoverable |
| Tier 1 · first customers | 2 (on a PaaS, the tier 0-1 default of [RUN-WHERE](RUN-WHERE.md): its config file), plus 4 for cloud resources if on a cloud with more than one environment | recovery in hours needs the setup in the repo; a VPS with cloud-init meets that |
| Tier 2 · growth | 4 (OpenTofu by default) + 3 or immutable images for hosts | repeatable environments, review of infra changes, drift visible |
| Tier 3 · enterprise or regulated | 4 + 5 | audited change and separation of duties (DOP18) need plan-in-PR, policy as code and a record of every apply |
| No ops people (`ops: 0`) | prefer PaaS with a config file (step 2) over step 4 | a Terraform setup nobody owns rots; a managed platform removes most resources to describe |
| `lock-in: avoid` | OpenTofu or Terraform | provider-agnostic workflow; Bicep and CDK tie the code to one cloud |
| Product competes with HashiCorp (hosted IaC, TACOS) | OpenTofu | Terraform BSL forbids competitive offerings; see licensing below |

## Move up when
- **A second environment appears** (staging, DOP17): step 2 to step 4, so both come from the same code with
  different variables.
- **Someone asks "who changed this?"** and nobody knows, or an outage came from a console change: step 4 with
  plan in PR ([IAC-STATE](IAC-STATE.md)).
- **More than ~3 long-lived hosts** configured by hand or by per-host scripts (illustrative threshold): add
  Ansible (step 3) or move to images ([IAC-HOSTS](IAC-HOSTS.md)).
- **Two teams change the same infrastructure**, or an auditor asks for change records: step 5 (policy, plan in
  PR, run history).
- **HCL becomes a programming problem** (deep loops, generated configs, unit tests of logic): consider Pulumi or
  generating HCL, not more Terraform tricks.

## Do not adopt when
- **One PaaS app with a managed database** (Render, Fly.io, Railway, Heroku-like): the platform's config file is
  the IaC; Terraform adds a state file to protect for a dozen settings.
- **Nobody will own it**: half-adopted IaC (some resources in code, others clicked) is worse than a runbook,
  because the code lies. Either import everything that matters or keep step 1-2.
- **CDK for Terraform (CDKTF)**: HashiCorp sunset it on 2025-12-10 (no further fixes) and the repository is now
  archived. Do not start on it; migrate with `cdktf synth --hcl` to plain HCL, or to Pulumi.
- **Pulumi Cloud or HCP Terraform for a single developer**: a self-managed S3/GCS backend is free and enough
  ([IAC-STATE](IAC-STATE.md)).
- **Platform step (5) below tier 2**: TACOS, module registries and policy engines cost more than they protect
  when one or two people change infra.

## Minimum good setup
**Licensing (decides OpenTofu vs Terraform):**
- Terraform moved from MPL 2.0 to **BSL 1.1** for releases after 2023-08-10. End users may use, modify and
  redistribute it, except to build a product that competes with HashiCorp's offerings. Packer is under the same
  BSL since 1.10.0 (converts to MPL 2.0 four years after each publication). Terraform is now an IBM company
  product.
- **OpenTofu** is the MPL 2.0 fork, in the Linux Foundation and a CNCF Sandbox project since 2025-04-23. It
  reads the same HCL, uses its own registry, and adds features Terraform lacks (client-side state encryption
  since 1.7, see [IAC-STATE](IAC-STATE.md)). Latest stable at the time of reading: OpenTofu v1.13.11, Terraform v1.17.3; the
  two drift apart slowly, so do not assume every new feature exists in both.
- Default: **OpenTofu** for new projects (open license, state encryption built in); **stay on Terraform** if the
  team already uses HCP Terraform or Terraform Enterprise and is not a competitor. Migration between the two is
  mostly a binary swap for current versions; test on a copy of the state first.

**Repository shape (step 4):**
```
infra/
  modules/            # reusable pieces, versioned
  envs/staging/       # one root per environment, its own backend and state
  envs/production/
  .terraform.lock.hcl # committed in every root (DOP02)
```
- Pin the tool: `required_version` in `terraform {}` and a `.opentofu-version` / `.terraform-version` or a
  `mise.toml` so CI and laptops run the same binary.
- CI on every PR: `tofu fmt -check`, `tofu validate`, `tflint`, a scanner (Checkov or Trivy), `tofu plan`
  posted to the PR ([IAC-STATE](IAC-STATE.md)).
- Cloud credentials in CI via OIDC where the target supports it, otherwise a deploy-scoped token in the
  environment's secrets; never long-lived personal or admin keys (DOP05).

**Dangerous defaults:** local state on a laptop (lost laptop, lost infra map); secrets in `.tfvars` committed;
`terraform apply -auto-approve` from a laptop on production; provisioners (`remote-exec`) used as
configuration management.

## Automate
- Step 2: the bootstrap script runs from CI or by hand with a recorded command; cloud-init runs at boot.
- Step 3: `ansible-lint` in CI; playbook runs from CI or a scheduled job; `--check --diff` before real runs.
- Step 4: fmt, validate, lint, scan, plan on PR; apply on merge for non-production; apply to production after a
  reviewed plan (DOP18).
- Leave manual on purpose: the bootstrap of the state bucket and the CI identity (chicken and egg; document it),
  account or organisation creation, DNS registrar changes, destroying production resources.

## Where to look
- **In the repo**: `**/*.tf`, `**/*.tofu`, `**/.terraform.lock.hcl`, `**/terragrunt.hcl`, `.terraform-version`,
  `.opentofu-version`; `Pulumi.yaml`, `Pulumi.*.yaml`; `cdk.json`, `cdktf.json` (deprecated); `**/*.bicep`,
  `*.bicepparam`; `**/template.y*ml` with `AWSTemplateFormatVersion`; `ansible.cfg`, `playbook*.yml`,
  `site.yml`, `roles/*/tasks/main.yml`, `inventory*`; `cloud-init*.y*ml`, `user-data*`, `#cloud-config` headers;
  `*.pkr.hcl`; `atlantis.yaml`, `spacelift`/`env0` config; `README` sections listing console steps (step 1).
- **Outside the repo** (read-only): `tofu version` / `terraform version`; `tofu state list` (count resources);
  `tofu plan -detailed-exitcode` (2 = drift or pending change); cloud audit logs (CloudTrail, Azure Activity Log,
  GCP Audit Logs) for console-made changes; `pulumi stack ls`; `az deployment group list`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Console change overwritten by the next apply | plan shows an unexpected update or destroy | stop; decide which side is right; write it into code or revert it in the console |
| Provider upgrade changes behaviour | plan shows many changes after `init -upgrade` | revert the lock file; upgrade in its own PR with the changelog read |
| Resource replaced instead of updated (database, volume) | plan says `-/+ must be replaced` | never apply; add `lifecycle { prevent_destroy = true }` on stateful resources; use `moved` blocks for renames |
| Only one person can run it | bus factor 1 | runbook for `init/plan/apply`, CI does the apply |
| CDKTF project | archived dependency | `cdktf synth --hcl`, then plain HCL |

## Cost levers
- The tools are free; the bill is people. Each step adds review and upkeep time: adopt the lowest step that
  gives recoverability.
- Managed runners bill per resource (HCP Terraform per resource-hour beyond the free 500; Pulumi Cloud from
  $0.1825 per resource-month on Essentials). A self-managed backend plus CI is free; move to a paid TACOS only
  for run history, policy and RBAC you would otherwise build.
- Ephemeral environments created by IaC must have a `destroy` path, or they become the bill.

## Sources
- [HashiCorp adopts Business Source License](https://www.hashicorp.com/en/blog/hashicorp-adopts-business-source-license) · HashiCorp · BSL 1.1 from 2023-08-10, competitive-use restriction (read 2026-12-04)
- [Packer LICENSE](https://github.com/hashicorp/packer/blob/main/LICENSE) · HashiCorp · BSL 1.1 since Packer 1.10.0, MPL 2.0 after four years (read 2026-12-04)
- [OpenTofu LICENSE](https://github.com/opentofu/opentofu/blob/main/LICENSE) · OpenTofu · MPL 2.0 (read 2026-12-04)
- [OpenTofu at CNCF](https://www.cncf.io/projects/opentofu/) · CNCF · Sandbox since 2025-04-23 (read 2026-12-04)
- [OpenTofu 1.7.0 release](https://opentofu.org/blog/opentofu-1-7-0/) · OpenTofu · state encryption, removed block, loopable imports (read 2026-12-04)
- [OpenTofu releases](https://github.com/opentofu/opentofu/releases) · GitHub · current version (read 2026-12-04)
- [Terraform releases](https://github.com/hashicorp/terraform/releases) · GitHub · current version (read 2026-12-04)
- [Pulumi LICENSE](https://github.com/pulumi/pulumi/blob/master/LICENSE) · Pulumi · Apache 2.0 (read 2026-12-04)
- [Pulumi pricing](https://www.pulumi.com/pricing/) · Pulumi · Free, Essentials $40, Pro $400, per-resource rates, free self-managed backend (read 2026-12-04)
- [HCP Terraform plans](https://developer.hashicorp.com/terraform/cloud-docs/overview) · HashiCorp · Free up to 500 managed resources, concurrency per plan (read 2026-12-04)
- [What is Bicep?](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview) · Microsoft · Azure-only, no state file, what-if, free (read 2026-12-04)
- [What is the AWS CDK?](https://docs.aws.amazon.com/cdk/v2/guide/home.html) · AWS · languages, deploys through CloudFormation (read 2026-12-04)
- [terraform-cdk repository](https://github.com/hashicorp/terraform-cdk) · HashiCorp · CDKTF sunset 2025-12-10, repository archived, `cdktf synth --hcl` migration (read 2026-12-04)
- [Ansible introduction](https://docs.ansible.com/ansible/latest/getting_started/introduction.html) · Ansible · agentless, SSH, idempotent playbooks (read 2026-12-04)
- [cloud-init introduction](https://docs.cloud-init.io/en/latest/explanation/introduction.html) · Canonical · first-boot configuration (read 2026-12-04)
