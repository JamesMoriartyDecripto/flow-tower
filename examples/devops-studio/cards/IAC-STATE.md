# IAC-STATE · Where does the IaC state live, and how do we change infrastructure safely?

- **Area**: iac
- **Owner**: runtime
- **Related checks**: DOP20, DOP02, DOP05, DOP12, DOP17, DOP18
- **Last checked**: 2026-12-04

## Short answer
State goes in a **remote backend with locking, versioning and encryption** from the first day a second person
or CI runs the tool: an object-storage bucket (S3 with `use_lockfile = true`, GCS, Azure Blob) is enough and
costs cents. Keep **one state per environment** (separate root folders, separate backends; production in a
separate project or account from tier 1, separate accounts with separate credentials from tier 2), commit `.terraform.lock.hcl`, pin module versions, and post `plan` on every
pull request. Secrets never go in `.tfvars` or the state: use write-only arguments or ephemeral resources, or let
the secret manager generate them. Policy as code, drift schedules and a TACOS come at tier 2-3.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Local state, one person, not committed | a throwaway prototype only | 0 | one person | none |
| 2 | Remote backend in object storage: versioning on, encryption on, native lock (`use_lockfile`), public access blocked | first shared use, tier 1 | under $1 for storage (illustrative) | basic cloud IAM | an hour |
| 3 | Separate state per environment and per component (network, data, app); modules pinned; lock file committed | staging + production, tier 1-2 | same | HCL module design | a day or two |
| 4 | Plan in PR from CI with OIDC (or a scoped token where the target has no OIDC), apply after review; lint and security scan (tflint, Checkov or Trivy) | 2+ people change infra, DOP18 | CI minutes | CI, OIDC | 1-3 days |
| 5 | Client-side state encryption (OpenTofu `encryption` block with KMS; Terraform relies on the backend: S3 with SSE-KMS or GCS with a customer key, read access limited to the deploy role, to verify for your version), scheduled drift detection | `data: sensitive`, regulated, or state holds connection details | KMS key, cents to a few dollars | KMS | a day |
| 6 | Policy as code on the plan (OPA/Conftest, Sentinel/OPA in HCP Terraform), TACOS with run history and RBAC (HCP Terraform, Spacelift, env0, Scalr, or Atlantis self-hosted) | tier 3, several teams, auditors | HCP Terraform free to 500 resources then per resource-hour; others to verify | platform owner | weeks |

## Default by profile
This table applies once [IAC-TOOLS](IAC-TOOLS.md) step 4 (OpenTofu or Terraform) is chosen; before that
(runbook, bootstrap scripts or a PaaS config file) there is no state file to keep.

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 2 (1 only if it is truly throwaway) | the bucket costs nothing and a lost laptop otherwise loses the map of the infra |
| Tier 1 · first customers | 3 | staging must not share a state, or a staging apply can touch production |
| Tier 2 · growth | 4, plus scheduled drift plan | repeatable, reviewed changes; drift caught before an incident |
| Tier 3 · enterprise or regulated | 5 + 6 | audited change, separation of duties, encryption with managed keys, policy evidence |
| `data: sensitive` (any tier) | at least 5 | state contains resource attributes, connection strings and anything not ephemeral, in clear text unless encrypted client-side |
| Solo developer, `ops: 0` | 2-3, apply from CI | the PR is the review record even alone |

## Move up when
- **A second person or CI runs apply**: step 2 now (locking). Two concurrent applies on local state corrupt it.
- **Staging appears**: step 3; never use CLI workspaces as the only separation between staging and production
  (HashiCorp: workspaces are not suitable when deployments need different credentials and access controls).
- **One apply touches more than ~50 resources** or takes more than ~10 minutes (illustrative): split the state
  by component and lifecycle (network rarely, app often).
- **A console change caused an incident**, or drift was found twice in a quarter: scheduled `plan
  -detailed-exitcode` (exit code 2 = changes) with an alert.
- **A reviewer misses a destructive change in a plan**: policy as code that blocks deletes of stateful resources
  and IAM changes without a second approval.
- **An auditor asks for who applied what**: TACOS or CI logs kept for the retention the frame requires.

## Do not adopt when
- **TACOS for one or two people**: CI plus a bucket backend gives plan-in-PR for free.
- **Terragrunt or another wrapper before you need DRY across 3+ environments**: plain roots with modules are
  easier to read; add a wrapper only when copy-paste of backend blocks is the real pain.
- **Policy engines with no policies to write**: start with Checkov/Trivy built-in rules; write Rego only for
  rules that a built-in check does not cover (for example "no public bucket in production account").
- **Exotic backends** (`consul`, `pg`, `http`) when the cloud has object storage: more to run and back up.

## Minimum good setup
AWS CDK and CloudFormation keep the state in the CloudFormation stack, not in a file: what this card says
about the state file becomes stack termination protection, a stack policy on stateful resources, and change
sets reviewed before they run.

**Backend (OpenTofu or Terraform, S3 example):**
```hcl
terraform {
  required_version = "~> 1.13"            # tool pin; same idea for Terraform ~> 1.17
  backend "s3" {
    bucket       = "acme-tfstate-prod"     # one bucket or prefix per environment
    key          = "app/terraform.tfstate"
    region       = "eu-central-1"
    encrypt      = true                    # server-side encryption
    kms_key_id   = "arn:aws:kms:...:key/..."  # optional customer-managed key
    use_lockfile = true                    # native S3 lock (.tflock object)
  }
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }  # illustrative major
  }
}
```
- Bucket: versioning on (recover a bad state), public access blocked, access limited to the CI role and break-glass
  admins. Terraform marks **DynamoDB locking as deprecated** (to be removed in a future minor); OpenTofu keeps both
  and prefers `use_lockfile`.
- GCS and Azure Blob backends lock natively; enable object versioning on them too.
- **OpenTofu client-side encryption** (since 1.7): an `encryption {}` block with a key provider (PBKDF2, AWS KMS, GCP
  KMS, Azure Key Vault, OpenBao) and `aes_gcm`; encrypts state **and plan files**. Back up the key and a copy of the
  plain state before enabling; migrating needs the `unencrypted` method plus a `fallback` block; one key per state.
  Losing the key loses the state.

**Layout:** `envs/<env>/` roots, each with its own backend key and credentials; shared code in `modules/`.
Production in a separate cloud account/subscription/project where possible.

**Pinning:**
- Commit `.terraform.lock.hcl` (providers only, with checksums). Generate multi-platform hashes so CI and
  laptops agree: `tofu providers lock -platform=linux_amd64 -platform=darwin_arm64`.
- The lock file does **not** pin modules: pin registry modules with an exact `version`, git modules with
  `?ref=<tag>` or a full commit SHA for third-party code.
- Let Renovate or Dependabot open PRs for providers and modules; review the plan they produce.

**Plan in PR (GitHub Actions sketch):**
```yaml
permissions: { contents: read, id-token: write, pull-requests: write }   # DOP04, DOP05
steps:
  - run: tofu init -input=false
  - run: tofu fmt -check -recursive && tofu validate
  - run: tflint --recursive
  - run: checkov -d . --quiet          # or: trivy config .
  - run: tofu plan -input=false -out=tfplan -detailed-exitcode || [ $? -eq 2 ]
  - run: tofu show -json tfplan > plan.json && conftest test plan.json   # tier 3 policies
```
Apply only from the default branch after review, from the same commit; production apply behind an environment
with required reviewers (DOP18). Plan files contain sensitive values in clear text: never upload them as public
artifacts.

**Secrets in IaC:**
- `sensitive = true` only hides values in output; they **are still stored in state and plan**.
- Use **write-only arguments** (`password_wo` + `password_wo_version`, Terraform 1.11+, supported in current
  OpenTofu docs) and **ephemeral resources/variables** (Terraform 1.10+) so values never reach state or plan;
  provider support varies per resource.
- Better: let the platform generate and hold the secret (for example RDS-managed master password, Secret Manager
  with rotation) and reference it by name.
- No secret in `*.tfvars` in git (DOP12); pass via CI secrets or OIDC-fetched from a secret manager.

**Drift detection:** nightly `tofu plan -detailed-exitcode -lock=false` per root (read-only role); exit 2 opens
an issue or alerts. `-refresh-only` shows what changed outside the code without proposing to revert it.

## Automate
- Every PR: fmt, validate, tflint, Checkov/Trivy, plan as a PR comment.
- Merge: apply to non-production automatically; production after approval.
- Nightly: drift plan per root; provider/module update PRs weekly.
- Leave manual on purpose: `state rm`, `state mv`, `import` in production (do them as code with `removed`,
  `moved` and `import` blocks where the tool supports it, reviewed in a PR), unlocking a stuck lock, key rotation
  of the state encryption.

## Where to look
- **In the repo**: `backend "` blocks (type, `use_lockfile`, `encrypt`, `dynamodb_table`); `encryption {` block;
  `*.tfstate`, `*.tfstate.backup`, `.terraform/` committed (a finding); `.terraform.lock.hcl` per root; module
  `source` without `version` or `ref`; `*.tfvars` with secrets; `envs/*/` or `environments/*/` folders vs
  `terraform.workspace` used for prod/staging; `.tflint.hcl`, `.checkov.y*ml`, `trivy.yaml`, `policy/*.rego`,
  `atlantis.yaml`; workflows running `tofu plan`/`terraform plan`; `sensitive = true` on secret variables;
  `_wo` arguments; `prevent_destroy`.
- **Outside the repo** (read-only): `aws s3api get-bucket-versioning`, `get-bucket-encryption`,
  `get-public-access-block` on the state bucket; `gcloud storage buckets describe`; `tofu state list`;
  `tofu plan -detailed-exitcode -lock=false`; CI run history for applies.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Stuck lock after a killed run | `Error acquiring the state lock` | confirm no run is active (CI, colleagues), then `force-unlock <id>`; never by habit |
| Corrupted or wrong state pushed | plan wants to recreate everything | stop all applies; restore the previous object version from the bucket |
| Drift from a console change | nightly plan exit 2 | find the actor in the cloud audit log; codify or revert |
| Accidental destroy in a plan | `-/+` or `destroy` on a database | do not apply; `prevent_destroy`; fix renames with `moved` |
| Lost state encryption key | `tofu` cannot decrypt | restore key from backup; without it, re-import resources into a new state |
| Secret found in state | scanner or review | rotate the secret; move to write-only/ephemeral or a secret manager; restrict state access |

## Cost levers
- Object storage for state is negligible; KMS keys cost a small monthly fee per key plus requests (to verify
  per cloud).
- TACOS pricing scales with resources under management or runs: split out resources that never change, or keep
  CI-based plan/apply until RBAC or audit really require the service.
- Drift jobs and plans call cloud APIs: schedule per root nightly, not every hour.

## Sources
- [S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3) · HashiCorp · `use_lockfile`, DynamoDB locking deprecated, `encrypt`, `kms_key_id`, versioning advice (read 2026-12-04)
- [OpenTofu S3 backend](https://opentofu.org/docs/language/settings/backends/s3/) · OpenTofu · native S3 locking preferred, DynamoDB still supported (read 2026-12-04)
- [OpenTofu state and plan encryption](https://opentofu.org/docs/language/state/encryption/) · OpenTofu · key providers, methods, plan encryption, migration warnings (read 2026-12-04)
- [OpenTofu 1.7.0](https://opentofu.org/blog/opentofu-1-7-0/) · OpenTofu · state encryption introduced (read 2026-12-04)
- [OpenTofu remote state](https://opentofu.org/docs/language/state/remote/) · OpenTofu · remote state and locking for teams (read 2026-12-04)
- [Sensitive data in state](https://developer.hashicorp.com/terraform/language/state/sensitive-data) · HashiCorp · state stores secrets, `sensitive` is display-only (read 2026-12-04)
- [Ephemeral values](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/ephemeral) · HashiCorp · ephemeral resources and write-only arguments (read 2026-12-04)
- [Terraform 1.10 ephemeral values](https://www.hashicorp.com/en/blog/terraform-1-10-improves-handling-secrets-in-state-with-ephemeral-values) · HashiCorp · ephemeral variables and resources, 2024-11-27 (read 2026-12-04)
- [Terraform 1.11 write-only arguments](https://hashicorp.com/blog/terraform-1-11-ephemeral-values-managed-resources-write-only-arguments) · HashiCorp · 1.11 GA 2025-03-03, supported resources (read 2026-12-04)
- [OpenTofu ephemerality](https://opentofu.org/docs/language/ephemerality/) · OpenTofu · ephemeral variables, resources, write-only attributes (read 2026-12-04)
- [Dependency lock file](https://developer.hashicorp.com/terraform/language/files/dependency-lock) · HashiCorp · providers only, commit it, multi-platform hashes (read 2026-12-04)
- [Module sources](https://developer.hashicorp.com/terraform/language/modules/sources) · HashiCorp · `version` and `?ref=` pinning (read 2026-12-04)
- [CLI workspaces](https://developer.hashicorp.com/terraform/cli/workspaces) · HashiCorp · not suitable for separate credentials and access controls (read 2026-12-04)
- [terraform plan](https://developer.hashicorp.com/terraform/cli/commands/plan) · HashiCorp · `-detailed-exitcode`, `-refresh-only`, plan file holds secrets (read 2026-12-04)
- [OPA and Terraform](https://www.openpolicyagent.org/docs/terraform) · OPA · policies on plan JSON (read 2026-12-04)
- [Conftest](https://www.conftest.dev/) · Conftest · Rego tests on structured config, HCL2 (read 2026-12-04)
- [Checkov](https://www.checkov.io/1.Welcome/What%20is%20Checkov.html) · Prisma Cloud · 750+ IaC policies (read 2026-12-04)
- [TFLint](https://github.com/terraform-linters/tflint) · terraform-linters · provider rules, deprecated syntax, unused declarations (read 2026-12-04)
- [Trivy misconfiguration scanning](https://trivy.dev/latest/docs/scanner/misconfiguration/) · Aqua Security · Terraform, CloudFormation, Kubernetes, Helm checks (read 2026-12-04)
- [Atlantis](https://www.runatlantis.io/) · Atlantis · self-hosted plan/apply in pull requests (read 2026-12-04)
- [HCP Terraform plans](https://developer.hashicorp.com/terraform/cloud-docs/overview) · HashiCorp · free to 500 resources, concurrency (read 2026-12-04)
- [OpenID Connect in GitHub Actions](https://docs.github.com/en/actions/concepts/security/openid-connect) · GitHub · short-lived cloud credentials (read 2026-12-04)
