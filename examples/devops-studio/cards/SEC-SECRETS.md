# SEC-SECRETS · Where do our secrets live, who can read them, and what happens when one leaks?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP05, DOP12, DOP16, DOP29, DOP34
- **Last checked**: 2026-12-04

## Short answer

Keep every secret out of the repo and its history, give the running service only the secrets it needs, and
let CI deploy through OIDC where the target supports it (otherwise a deploy-scoped platform token in the
environment's secrets) instead of a broad stored key. For one service on a host or a PaaS, the
platform's secret settings (or a root-owned file outside the repo) plus a leak scanner in pre-commit and CI
are enough. Encrypt secrets into the repo with SOPS + age when configuration lives in git (IaC, GitOps) or
several people deploy. Move to a cloud secret manager when you run on that cloud and need audit or automatic
rotation; run Vault or OpenBao only for dynamic credentials or PKI, with someone whose job includes it.

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · platform or host secrets | PaaS secret settings (Fly, Render, Railway, Vercel, Heroku-style config vars), or a file outside the repo read by the supervisor (systemd `LoadCredential=` or `EnvironmentFile=`, mode 0600); a committed `.env.example` with names only | one service, one or two people with production access | 0 | anyone who deploys | an hour |
| 2 · encrypted in git | [SOPS](https://getsops.io/docs/) with [age](https://getsops.io/docs/usage/identities/age/) recipients (or a cloud KMS key as recipient); decrypted at deploy | config and IaC live in git, several deployers, GitOps (Flux, Argo CD) | 0 with age; KMS keys cost per key and per request (to verify per cloud) | one person who owns the recipient list | a day |
| 3 · managed secret store | AWS Secrets Manager ($0.40 per secret per month, $0.05 per 10,000 API calls), AWS SSM Parameter Store (standard parameters free), Google Secret Manager ($0.06 per active version per location, $0.03 per 10,000 accesses; 6 versions and 10,000 accesses free; to verify), Azure Key Vault (to verify); SaaS: Infisical (free for 5 identities; Pro $20 per identity per month billed annually; MIT core you can self-host), Doppler (to verify) | you run on that cloud; auditors ask who read what; rotation must be automatic | 20 secrets on AWS Secrets Manager: about $8 plus calls | someone who writes IAM policies | days |
| 4 · secrets platform | [OpenBao](https://openbao.org/) (MPL-2.0, OpenSSF) or HashiCorp Vault (BSL 1.1 since 1.15; managed HCP Vault, price to verify): dynamic database and cloud credentials, PKI, leases | many services, short-lived per-service database credentials required, internal PKI, multi-cloud | 3-node HA cluster on your own VMs, plus the people (illustrative: a few hundred a month in compute; the people cost more) | at least two people who can unseal, upgrade, back up and restore it | weeks |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | nothing to rotate yet; what matters is that no secret reaches git or a client bundle |
| Tier 1 · first customers | 1, or 2 if config is in git | add the leak scanner in CI; deploy with OIDC where the target supports it, otherwise a deploy-scoped platform token in the environment's secrets; write the leak runbook |
| Tier 2 · growth | 2 or 3 | several services and deployers: one store with per-service access and an access log |
| Tier 3 · enterprise or regulated | 3, 4 only for dynamic credentials or PKI | audit trail of reads, rotation evidence, separation of admin and consumer roles |
| `ops` = 0 | 1 to 3, never 4 | a self-hosted secrets platform is a production system of its own; a managed store is not |
| `data` = `sensitive` | at least 3 for database and payment credentials | per-service identities and a read log make a breach investigation possible |
| `regulated` (SOC 2, ISO 27001, PCI DSS) | 3 | auditors ask for access control, logs and rotation records over the audit period |

## Move up when

- A production secret was shared by chat, email or a ticket: move to 2 or 3 the same week and rotate it.
- More than one person deploys, or more than one environment needs different values: move to 2.
- An auditor or a customer questionnaire asks "who accessed this secret": move to 3 (step 2 has no read log).
- A contract or policy requires rotation on a schedule, or more than about 20 secrets across 3 or more
  services (illustrative): move to 3 and use its rotation hooks.
- Short-lived per-service database credentials or an internal CA are a requirement: move to 4, managed if
  `ops` is small.

## Do not adopt when

- **Vault or OpenBao for one app**: unsealing, upgrades and backups cost more than they protect. Use 3.
- **A secret manager call on every request**: it adds latency and cost and turns an outage of the store into
  your outage. Read at start or cache with a short TTL.
- **Secrets as Docker build args or `ENV`**: they persist in the image ([Docker](https://docs.docker.com/build/building/secrets/)).
  Use `RUN --mount=type=secret` at build time and runtime injection for the service.
- **Rewriting git history as the fix for a leak**: the secret is already copied. Revoke and rotate first
  ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)).
- **Calendar rotation of every secret**: rotate by risk and on any suspicion of exposure; NIST no longer
  asks for periodic password changes ([SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html)).

## Minimum good setup

**Repo** (DOP12, DOP34): `.gitignore` has `.env*` and `!.env.example`; the example lists every variable with
a dummy value, and the service refuses to boot on a missing or example value. A committed development `.env`
is a trap even with dummy values: a CI or deploy job that checks out the repo loads it, so a secret missing from
the job falls back to the development value (and often to a development mode that only warns). Deploy jobs
delete it or set every variable explicitly, and fail when one is empty. pydantic-settings: set
`env_ignore_empty=True`, or an empty `VAR=` from the platform silently overrides the `.env` value and the
default.

**Host** (step 1): prefer systemd credentials over environment variables. They are not inherited by child
processes and the kernel checks access on each read ([systemd](https://systemd.io/CREDENTIALS/)).

```ini
# /etc/systemd/system/api.service (excerpt)
[Service]
User=api
LoadCredential=db-url:/etc/api/db-url      # file is root:root 0600; the service reads $CREDENTIALS_DIRECTORY/db-url
# or, bound to this machine's TPM: LoadCredentialEncrypted=db-url:/etc/api/db-url.cred (systemd-creds encrypt)
```

**SOPS + age** (step 2): two recipients at least, one of them kept offline, so a lost laptop is not a
lost secret.

```yaml
# .sops.yaml
creation_rules:
  - path_regex: secrets/prod\..*\.yaml$
    age: >-
      age1<deployer-key>,
      age1<offline-recovery-key>
```

`sops edit secrets/prod.app.yaml` to change a value; after changing recipients run `sops updatekeys` and,
when a key was removed, `sops rotate` to renew the data key ([SOPS key management](https://getsops.io/docs/usage/key-management/)).
The private key lives in `~/.config/sops/age/keys.txt` or `SOPS_AGE_KEY_FILE`, never in the repo.

**CI to cloud with OIDC** (DOP05): no long-lived cloud key in CI secrets. Where the target has no OIDC
trust (many PaaS), use a token scoped to deploying that one service, stored in the production environment's
secrets and rotated on any leaver. The job asks GitHub for a token
valid for that job only ([GitHub OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect)).

```yaml
permissions:
  id-token: write      # only lets the job request the OIDC token
  contents: read
jobs:
  deploy:
    environment: production
    steps:
      - uses: aws-actions/configure-aws-credentials@<full-commit-sha>
        with:
          role-to-assume: arn:aws:iam::<account>:role/deploy-prod
          aws-region: eu-central-1
```

Restrict the cloud trust policy on the `sub` claim, for example
`repo:<org>/<repo>:environment:production` ([claims](https://docs.github.com/en/actions/reference/security/oidc)),
never on the organisation alone. Let the deployed workload fetch its own runtime secrets with its platform
identity instead of passing them through the pipeline (OWASP).

**Leak scanning**: gitleaks (MIT) in pre-commit and in CI on every pull request, with the repo's custom
rules (this studio ships `gitleaks.toml`). Gitleaks is now feature-complete and receives security fixes only;
its authors continue in [Betterleaks](https://github.com/betterleaks/betterleaks) (MIT, optional live
validation). [TruffleHog](https://github.com/trufflesecurity/trufflehog) (AGPL-3.0) checks whether a found
secret is still live (`--results=verified`). GitHub push protection is free on public repositories; on
private ones it needs GitHub Secret Protection, $19 per active committer per month
([GitHub](https://github.com/security/plans)).

**Dangerous defaults to name**: build-time variables with a client prefix (`VITE_`, `NEXT_PUBLIC_`) ship to
the browser; `docker inspect` and `/proc/<pid>/environ` show environment variables; frameworks that print
config at startup put secrets in logs (DOP29); a `pull_request_target` workflow that checks out fork code can
read secrets.

## Automate

- Step 1: the scanner in pre-commit and CI; a boot check for missing variables. Leave rotation manual, with
  a runbook.
- Step 2: decrypt in the deploy job (the age key or KMS access only in the production environment); Renovate
  or Dependabot keep the SOPS binary current.
- Step 3: managed rotation for database credentials (AWS Secrets Manager rotation functions); IaC
  (Terraform/OpenTofu) creates the secret *containers* and policies, never the values; External Secrets
  Operator syncs into Kubernetes.
- Step 4: dynamic credentials with short leases; audit device to your log store.
- Keep manual on purpose: revoking a leaked key at the provider, and approving a new recipient or admin.

## Where to look

- **In the repo**: `.env`, `.env.*` (and whether git ignores them), `.env.example`; `.sops.yaml`,
  `*.enc.yaml`, `*.enc.json`, `secrets/`; `.gitleaks.toml`, `gitleaks.toml`, `.pre-commit-config.yaml`;
  workflows: `secrets.` references, `aws-access-key-id`, `AWS_SECRET_ACCESS_KEY`, `id-token: write`,
  `google-github-actions/auth`, `azure/login`; Dockerfile `ARG|ENV .*(TOKEN|KEY|SECRET|PASSWORD)` and
  `--mount=type=secret`; Kubernetes `kind: Secret`, `SealedSecret`, `ExternalSecret`; Terraform
  `aws_secretsmanager_secret`, `google_secret_manager_secret`, `azurerm_key_vault_secret`, `vault_*`;
  systemd `EnvironmentFile=`, `LoadCredential`; pm2 `env:` blocks with literal values.
- **Outside the repo** (read-only): `gh secret list` and `gh variable list` (names only);
  `gh api repos/<o>/<r>/secret-scanning/alerts`; `aws secretsmanager list-secrets` (metadata);
  `aws ssm describe-parameters`; `gcloud secrets list`; `gitleaks git --redact -v` on a fresh clone;
  `systemctl show <unit> -p LoadCredential -p EnvironmentFiles`; `stat -c '%a %U' /etc/<app>/*`.

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Secret leaked (commit, log, screenshot) | scanner alert, provider notification, unexpected usage | revoke at the provider, rotate, deploy, then remove from code and logs; check the provider's access log for use since the leak; record it (OWASP order: revoke, rotate, delete, investigate) |
| Rotation broke the app | auth errors right after rotation | apps cache credentials; use two-credential rotation (add new, move consumers, revoke old) and restart or reload consumers |
| Lost age key or KMS access | `sops` cannot decrypt at deploy | decrypt with the offline recovery key; re-run `updatekeys`; test recovery once a year |
| Secret store unreachable or throttled | boot failures, 5xx at start | services keep running on cached values; alert on fetch errors; never fetch per request |
| CI key stolen from a compromised action | unexpected cloud API calls from CI | rotate everything that job could read; pin actions to SHAs (DOP03); OIDC tokens expire with the job |

The Trivy compromise of March 2026 is the worked example: hijacked action tags stole every secret the
runners could read, and the advisory's first step after upgrading was to rotate them all
([GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)).

## Cost levers

- Step 3 bills per secret: group related values of one service into one JSON secret, and delete unused ones.
- Cache reads; per-request reads are the main surprise on the API-call line.
- Parameter Store standard parameters are free for non-rotating config on AWS.
- Commercial scanners bill per committer: the open-source scanners in CI cover most small teams.

## Sources
- [pydantic-settings](https://github.com/pydantic/pydantic-settings) · pydantic (secondary source: docs read through Context7, checked with a local run of 2.16.4) · `env_ignore_empty` defaults to False, env vars outrank the dotenv file (read 2026-12-05)

- [Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) · OWASP · centralisation, rotation by risk, CI with OIDC, leak response order (read 2026-12-04)
- [SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) · NIST · no periodic password change, change on compromise (read 2026-12-04)
- [SOPS docs](https://getsops.io/docs/) · SOPS project · backends, `.sops.yaml`, `updatekeys`, `rotate` (read 2026-12-04)
- [age](https://getsops.io/docs/usage/identities/age/) · SOPS project · backends, `.sops.yaml`, `updatekeys`, `rotate` (read 2026-12-04)
- [key management](https://getsops.io/docs/usage/key-management/) · SOPS project · backends, `.sops.yaml`, `updatekeys`, `rotate` (read 2026-12-04)
- [OpenID Connect](https://docs.github.com/en/actions/concepts/security/openid-connect) · GitHub · short-lived job tokens, `id-token: write`, `sub` claim, SHA pinning (read 2026-12-04)
- [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc) · GitHub · short-lived job tokens, `id-token: write`, `sub` claim, SHA pinning (read 2026-12-04)
- [Secure use](https://docs.github.com/en/actions/reference/security/secure-use) · GitHub · short-lived job tokens, `id-token: write`, `sub` claim, SHA pinning (read 2026-12-04)
- [Credentials](https://systemd.io/CREDENTIALS/) · systemd · `LoadCredential=`, not inherited, `systemd-creds encrypt` (read 2026-12-04)
- [Build secrets](https://docs.docker.com/build/building/secrets/) · Docker · build args persist in the image; `--mount=type=secret` (read 2026-12-04)
- [Secrets Manager pricing](https://aws.amazon.com/secrets-manager/pricing/) · AWS · $0.40/secret, $0.05/10k calls; standard parameters free (read 2026-12-04)
- [Systems Manager pricing](https://aws.amazon.com/systems-manager/pricing/) · AWS · $0.40/secret, $0.05/10k calls; standard parameters free (read 2026-12-04)
- [Secret Manager pricing](https://cloud.google.com/secret-manager/pricing) · Google Cloud · $0.06/version, $0.03/10k accesses, free tier (read 2026-12-04; its price table did not render, so the figures come from search results quoting it: to verify)
- [Infisical pricing](https://infisical.com/pricing) · Infisical · free 5 identities, Pro price, MIT core (read 2026-12-04)
- [OpenBao](https://openbao.org/) · OpenSSF · Vault fork, MPL-2.0 (read 2026-12-04)
- [repository](https://github.com/openbao/openbao) · OpenSSF · Vault fork, MPL-2.0 (read 2026-12-04)
- [Vault LICENSE](https://raw.githubusercontent.com/hashicorp/vault/main/LICENSE) · HashiCorp/IBM · BSL 1.1 from 1.15, internal use allowed (read 2026-12-04)
- [gitleaks](https://github.com/gitleaks/gitleaks) · projects · licences, modes, feature-complete notice, live verification (read 2026-12-04)
- [Betterleaks](https://github.com/betterleaks/betterleaks) · projects · licences, modes, feature-complete notice, live verification (read 2026-12-04)
- [TruffleHog](https://github.com/trufflesecurity/trufflehog) · projects · licences, modes, feature-complete notice, live verification (read 2026-12-04)
- [GitHub Security plans](https://github.com/security/plans) · GitHub · prices, free on public repos (read 2026-12-04)
- [push protection](https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection) · GitHub · prices, free on public repos (read 2026-12-04)
- [GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23) · Aqua Security · CI secret theft through hijacked action tags (read 2026-12-04)
