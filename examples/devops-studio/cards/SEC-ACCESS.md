# SEC-ACCESS · Who can touch production, how do they prove it, and how do we take it away?

- **Area**: security
- **Owner**: security
- **Related checks**: DOP04, DOP05, DOP06, DOP18, DOP21
- **Last checked**: 2026-12-04

## Short answer

Every person signs in as themselves, with MFA, to every system that can change production: code host, cloud
or hosting console, DNS registrar, database console, CI. No shared logins except a sealed break-glass account.
For a small team that is the whole step: MFA everywhere (passkeys or security keys for admins), the cloud root
or owner account locked away, production apart (its own project or account on a hyperscaler, or its own app or
team on a PaaS), and a written offboarding list.
Add single sign-on when people join and leave often enough that removing them system by system gets missed,
or when a customer or auditor asks for it.

## The ladder

| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · named accounts + MFA | personal accounts with MFA on code host, cloud, registrar, DNS, CI, monitoring, email; root/owner credentials sealed; production in its own project or account (on a PaaS, its own app or team); SSH keys per person or a session manager | solo to about 5 people | 0; security keys about 25-60 per person once (illustrative) | the founder or tech lead | a day |
| 2 · roles and separate environments | least-privilege roles (read-only by default, deploy role, admin role); production in separate accounts from staging and dev, with separate credentials; humans use temporary credentials, workloads use roles; CI deploys with OIDC where the target supports it, otherwise a deploy-scoped platform token in the environment's secrets | 3+ engineers, a staging environment, customers with real data | 0 on AWS (billing is by resource use, not by account count); GCP projects and Azure subscriptions, to verify | one person who writes IAM | days |
| 3 · single sign-on | an identity provider (Google Workspace, Microsoft Entra ID, Okta, open-source Keycloak or authentik) federated into cloud (AWS IAM Identity Center, GCP Workforce Identity, Entra), code host and tools; groups map to roles; one place to disable a person | 10+ people, frequent joiners and leavers, SOC 2 or ISO 27001 asked | IdP and SSO tiers of SaaS tools, per user (to verify per vendor; SSO tiers often cost more than the base plan) | someone who owns the IdP | weeks |
| 4 · just-in-time and privileged access | standing access to production is zero; time-boxed elevation with approval (Entra PIM, AWS temporary elevated access, Teleport, StrongDM), session recording, access reviews each quarter, phishing-resistant MFA required | enterprise, regulated, `99.95%+`, separation of duties is a control | per-user licences (to verify); people time for reviews | security or platform team | months |

## Default by profile

| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | MFA and a sealed root account cost nothing and stop the commonest takeover |
| Tier 1 · first customers | 1, production in its own project or account (on a PaaS, its own app or team); the production go is a recorded go (PR comment or issue, DOP18 manual form) unless the repo is public or on GitHub Enterprise | a mistake in dev cannot touch customer data |
| Tier 2 · growth | 2 (separate accounts, separate credentials), 3 when headcount churns | roles per job, one place to remove a person |
| Tier 3 · enterprise or regulated | 3 and 4 | auditors test access reviews, approvals and logs over the period |
| `ops` = 0 | 1-2 with managed session access (no bastion to run) | nothing extra to patch |
| `data` = `sensitive` | at least 2; production data access logged and time-boxed | a breach investigation needs to know who read what |
| `regulated` = HIPAA | 2+ | the Security Rule requires unique user identification and an emergency access procedure ([45 CFR 164.312](https://www.law.cornell.edu/cfr/text/45/164.312)) |

## Move up when

- Someone left and you found an account of theirs still active weeks later: move to 3.
- More than one person has admin on production for day-to-day work: split read, deploy and admin roles (2).
- Staging and production share one cloud account or project, and a script or a person has hit the wrong one:
  separate them (2). AWS recommends several accounts even at the start, isolating production from
  non-production ([AWS](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/organizing-your-aws-environment.html)).
- A customer security questionnaire asks for SSO, access reviews or session logs: move to 3, plan 4.
- More than about 10 people hold production access (illustrative): standing access becomes the risk; plan 4.

## Do not adopt when

- **A self-hosted IdP for five people**: an outage of Keycloak locks you out of everything. Use the identity
  provider you already pay for (Google Workspace, Microsoft 365) and the SaaS tools' own MFA.
- **A bastion host you must patch** when the cloud offers session access: AWS Session Manager needs no open
  inbound port, no bastion and no SSH keys ([AWS](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html));
  GCP IAP TCP forwarding does the same ([Google Cloud](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding)).
- **SMS as the only second factor for admins**: NIST treats SMS and voice codes as restricted and codes typed
  by hand as not phishing-resistant ([SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)). Use
  passkeys or security keys for anyone who can change production.
- **Just-in-time tooling before roles exist**: approvals on top of an admin-for-everyone model only add delay.

## Minimum good setup

**Inventory first**: list every system that can change production or read its data, with who has which role:
code host org, cloud or hosting account, DNS registrar and DNS host, domain email, CI, container registry,
database console, monitoring, error tracker, payment provider, status page. The registrar and DNS are the
often-forgotten ones: whoever controls them controls the site.

**MFA**: required at the org level on the code host and the cloud. Admins use phishing-resistant MFA
(passkeys or FIDO2 security keys), as AWS recommends ([IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)).
Two keys per admin, one kept at home.

**Cloud**: humans federate and get temporary credentials; workloads use roles, not access keys; no IAM users
with keys except where a tool cannot do otherwise, and those keys are rotated and checked with "last used"
([AWS IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)). Start from
managed policies and tighten with the policy generated from CloudTrail activity (IAM Access Analyzer).

**Break-glass**: at least two emergency accounts not tied to one person, with phishing-resistant MFA
different from daily admin, excluded from policies that could lock them out, every sign-in alerting, and a
test at least every 90 days ([Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access)).
For a small team: the cloud root or owner account, MFA on two hardware keys, the password in a shared vault
or sealed envelope, an alert on root sign-in, and a yearly test.

**Host access**: no password SSH, no root login, one key per person, removed on offboarding; better, a
session manager (AWS SSM, GCP IAP with `roles/iap.tunnelResourceAccessor`, Azure Bastion) or a zero-trust
network with SSH (see [SEC-NETWORK](SEC-NETWORK.md)). Session Manager does not log the content of sessions that tunnel SSH or
port forwarding; use its native shell when you need command logs.

```text
# /etc/ssh/sshd_config.d/10-hardening.conf
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowGroups ssh-users
```

**Code host** (DOP04, DOP06, DOP18): default `GITHUB_TOKEN` read-only, branch protection with review by
someone other than the author; a production environment with required reviewers where the plan allows it (on
private repos only GitHub Enterprise; Free, Pro and Team: public repos only), otherwise a recorded go in a PR
or issue before the deploy; org owners kept to two.

**Database** (DOP21): one user per service with only the rights it needs; humans read production through a
read-only role, time-boxed where the database supports it.

**Offboarding checklist**: disable in the IdP (or each system at step 1), remove from code host org, revoke
personal access tokens and SSH keys, rotate any shared secret the person could read, transfer ownership of
their domains, repos and cloud resources, remove from on-call and from the break-glass list.

## Automate

- Step 1: a script or calendar entry to review the inventory every quarter.
- Step 2: IAM and role bindings as code (Terraform/OpenTofu), reviewed like code; GitHub teams as code.
- Step 3: SCIM provisioning from the IdP so leavers lose access everywhere at once.
- Step 4: access reviews generated from the IdP and cloud; alerts on root or break-glass use, on new admin
  grants and on MFA disabled.
- Keep manual on purpose: granting admin, adding someone to break-glass, and the decision to use it.

## Where to look

- **In the repo**: `CODEOWNERS`; workflow `permissions:` and `environment:`; `id-token: write`; Terraform
  `aws_iam_*`, `aws_organizations_*`, `aws_ssoadmin_*`, `google_project_iam_*`, `google_organization_iam_*`,
  `azurerm_role_assignment`, `github_team*`, `github_branch_protection*`; `sshd_config`, `authorized_keys`,
  cloud-init `ssh_authorized_keys`; Ansible `authorized_key`; pm2 or deploy scripts that SSH as `root`.
- **Outside the repo** (read-only): `gh api orgs/<org>` (`two_factor_requirement_enabled`),
  `gh api orgs/<org>/members?role=admin`, `gh api repos/<o>/<r>/branches/<b>/protection`;
  `aws iam get-account-summary` (root MFA, users), `aws iam generate-credential-report` then
  `aws iam get-credential-report` (keys and last use), `aws organizations list-accounts`;
  `gcloud projects get-iam-policy <project>`; `aws cloudtrail lookup-events` (90 days of management events
  free, [AWS](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html)).

## Operate it

| Failure | How it shows | First response |
|---|---|---|
| Phished or stolen admin session | sign-in from a new place, new access keys, new admins | revoke sessions, disable the user, rotate what they could read, review audit logs from the first odd event |
| Locked out (IdP down, lost MFA device) | nobody can sign in to the console | use break-glass; record the use; review after |
| Leaver still has access | found at review or by an alert | remove now, check the logs for activity after the leave date |
| Wrong environment changed | change in production meant for staging | separate accounts or projects; colour-coded consoles and CLI profiles named by environment |
| Audit log missing for the incident period | investigation stops at 90 days | create a trail or log sink to a separate account or bucket with retention |

## Cost levers

- Account and role separation costs nothing extra on AWS (to verify elsewhere); the cost is in SSO tiers of SaaS tools. Buy SSO
  where the tool holds production access or customer data, not everywhere.
- Hardware keys are the cheapest strong control per person.
- Session managers replace a bastion VM and its patching.

## Sources

- [Security best practices in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html) · AWS · federation, temporary credentials, phishing-resistant MFA, least privilege, last-used review (read 2026-12-04)
- [Organizing your AWS environment using multiple accounts](https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/organizing-your-aws-environment.html) · AWS · separate accounts from the start, production isolated (read 2026-12-04)
- [Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html) · AWS · no inbound ports, bastions or SSH keys; logging limits with SSH and port forwarding (read 2026-12-04)
- [Using IAP for TCP forwarding](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding) · Google Cloud · SSH without external IP, the IAP source range, tunnel role (read 2026-12-04)
- [Manage emergency access admin accounts](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access) · Microsoft · two break-glass accounts, FIDO2, alerts, test every 90 days (read 2026-12-04)
- [SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) · NIST · phishing resistance, SMS restricted (read 2026-12-04)
- [CloudTrail event history](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html) · AWS · 90 days of management events, free (read 2026-12-04)
- [45 CFR 164.312](https://www.law.cornell.edu/cfr/text/45/164.312) · Cornell LII (US CFR text) · unique user identification and emergency access required (read 2026-12-04)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · GitHub · required reviewers public-only on Free, Pro and Team (read 2026-12-04)
- [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use) · GitHub · read-only `GITHUB_TOKEN`, OIDC (read 2026-12-04)
