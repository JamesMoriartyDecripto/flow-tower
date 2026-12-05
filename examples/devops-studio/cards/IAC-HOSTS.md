# IAC-HOSTS · How do we configure, patch and rebuild our servers?

- **Area**: iac
- **Owner**: runtime
- **Related checks**: DOP11, DOP20, DOP39, DOP42, DOP16
- **Last checked**: 2026-12-04

## Short answer
This card applies if [RUN-WHERE](RUN-WHERE.md) chose a VM (step 3-4); on a PaaS, the tier 0-1 default, there
are no hosts to configure. With one or two VMs, a **`cloud-init.yaml` in the repo** (users, SSH keys, firewall, packages, the app's unit or
Compose file) plus **automatic security updates** is the minimum: test it by building a fresh host from the repo
alone. When hosts live long and there are more than a few, add **Ansible** playbooks for everything inside the
host, run from CI with `--check --diff` first. Move to **immutable images (Packer)** when hosts are replaced
rather than repaired: autoscaling groups, many identical nodes, or a regulated baseline to prove. Containers on a
PaaS or Kubernetes move most of this to the image build and the platform. What changes the answer: number of
hosts, `availability` (can a host be replaced without downtime) and `regulated`.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Hand-configured host with a written runbook (every command, every file edited) | tier 0, one VPS | 0 | Linux | hours |
| 2 | **cloud-init** user-data in the repo + provider image + unattended security updates | 1-3 hosts, tier 0-1, rebuild acceptable in an hour | 0 | Linux, YAML | a day |
| 3 | **Ansible** roles for packages, users, hardening, units, proxy, monitoring agent; cloud-init only bootstraps SSH and Python | 3+ long-lived hosts, on-prem or VPS, tier 1-2 | 0 (open source) | Ansible, Linux | days to a week |
| 4 | **Golden images with Packer** (provisioned by the same Ansible roles or shell), hosts replaced on every change; cloud-init only injects per-instance config | autoscaling, many identical nodes, tier 2-3 | build minutes plus image storage, a few dollars (illustrative) | Packer, the cloud's image service | 1-2 weeks |
| 5 | Fleet patching and compliance at scale: managed patch service (AWS Systems Manager Patch Manager, Azure Update Manager, Google OS Config) with baselines and reports, image pipeline with CVE scanning | regulated, 20+ hosts (illustrative), audit evidence needed | per-service, to verify | ops team | weeks |

Containers change the picture: the application's dependencies live in the image (built in CI), and the host only
needs the container runtime, users, firewall and updates. Keep the host layer as small as possible.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype, if RUN-WHERE chose a VM | 2 (1 at worst, with the runbook) | rebuildable in an hour is the whole goal |
| Tier 1 · first customers, if RUN-WHERE chose a VM | 2, or 3 with more than ~3 hosts; SSH never open to the internet ([SEC-NETWORK](SEC-NETWORK.md) step 2) | recovery in hours means a new host from the repo, not from memory |
| Tier 2 · growth, if RUN-WHERE chose VMs | 3 for long-lived hosts, 4 for replaceable fleets | repeatable changes; no snowflake servers; patching on a schedule |
| Tier 3 · enterprise or regulated, if RUN-WHERE chose VMs | 4 + 5 | a hardened, versioned baseline (CIS-style), evidence of patch status, no change made by hand |
| PaaS or managed Kubernetes | n/a: image build in CI only | the provider patches the hosts; patch the base image instead |
| `ops: 0` | prefer PaaS; otherwise 2 with automatic reboots in a window | a host nobody patches is the most common small-team breach path |

## Move up when
- **The rebuild test fails or takes more than the recovery target** (tier 1: hours): codify the missing steps
  (step 2 to 3).
- **More than ~3 hosts** or hosts differ in ways nobody can explain (illustrative): step 3.
- **Hosts are replaced by an autoscaler**, or a boot takes too long because cloud-init installs packages: bake
  them into an image (step 4).
- **A pending-reboot or unpatched-kernel finding repeats** across hosts: scheduled patching with reboots and a
  report (step 5, or a staggered timer at small scale).
- **An auditor asks which baseline each host runs**: versioned images or a managed patch service with
  compliance reports.

## Do not adopt when
- **Packer for one or two pet VMs**: an image pipeline, its storage and its rotation cost more than a cloud-init
  rebuild.
- **Ansible to create cloud resources** at scale: use OpenTofu/Terraform ([IAC-TOOLS](IAC-TOOLS.md)) and Ansible inside the host.
- **Puppet or Chef agents for a handful of hosts**: an agent and a server to run; agentless Ansible covers it.
- **Configuration drift fixes by SSH "just this once"**: the next rebuild loses it. Change the repo, re-run.
- **Immutable images without a way to roll out** (no load balancer, no second host): replacing the only host is
  downtime; stay mutable with Ansible until topology allows replacement.

## Minimum good setup
**cloud-init (step 2), illustrative:**
```yaml
#cloud-config
users:
  - name: deploy
    groups: [sudo]
    shell: /bin/bash
    ssh_authorized_keys: ["ssh-ed25519 AAAA... deploy@ci"]
ssh_pwauth: false
disable_root: true
package_update: true
packages: [unattended-upgrades, ufw, fail2ban]
write_files:
  - path: /etc/apt/apt.conf.d/52unattended-upgrades-local
    content: |
      Unattended-Upgrade::Automatic-Reboot "true";
      Unattended-Upgrade::Automatic-Reboot-Time "04:30";
runcmd:
  - [ufw, default, deny, incoming]
  # SSH only from an admin IP (placeholder) or a tunnel/VPN, never from the internet (SEC-NETWORK step 2);
  # with Tailscale use [ufw, allow, in, on, tailscale0, to, any, port, "22"] instead
  - [ufw, allow, from, 203.0.113.10, to, any, port, "22", proto, tcp]
  # 80 for HTTP-01 certificate issuance and the HTTP to HTTPS redirect, 443 for the app
  - [ufw, allow, "80/tcp"]
  - [ufw, allow, "443/tcp"]
  - [ufw, --force, enable]
```
- No secrets in user-data (it is readable from the instance metadata service and often from the console); fetch
  them at boot from a secret manager with the instance identity (DOP16).
- Ubuntu installs `unattended-upgrades` and enables security updates by default, daily; **automatic reboot is off
  by default**: kernel and libc fixes do not apply until a reboot. Set a reboot time, stagger it across hosts, or
  schedule reboots via the patch job. Test with `sudo unattended-upgrade -v --dry-run`.

**Ansible (step 3):**
- Layout: `inventory/{staging,production}`, `roles/<role>/`, `site.yml`; `ansible-lint` in CI.
- Run `ansible-playbook site.yml --check --diff --limit <one-host>` before the real run; check mode skips
  modules without support and tasks depending on registered results, so it is a preview, not a proof.
- `diff: false` on tasks that template secrets; secrets from Ansible Vault or a secret manager lookup.
- Pin collections in `requirements.yml` and the Ansible version in CI.

**Packer (step 4):**
- `*.pkr.hcl` with the base image pinned (by ID or a filtered most-recent with owner), provisioning by the same
  Ansible roles (the Ansible provisioner runs `ansible-playbook` from the build host over SSH), version label and
  build date as image tags.
- Rebuild images on a schedule (weekly, illustrative) and on critical CVEs, not only on app changes; scan the
  image; keep N-2 images for rollback, delete older ones.
- Packer is BSL 1.1 since 1.10.0 (like Terraform; see [IAC-TOOLS](IAC-TOOLS.md)).

**Rebuild from the repo alone (every step):** at least once per quarter (illustrative) and before calling a host
production-ready, create a new host with only the repo, the secret manager and the backup: provision (IaC),
configure (cloud-init/Ansible/image), deploy the app, restore data (DOP22), switch DNS or the load balancer. Time
it; that is the real recovery time for a lost host.

**Dangerous defaults:** password SSH login, SSH port 22 open to the internet, root login, `PermitRootLogin yes`; no automatic reboot after kernel
updates; hand edits on the host; base images pulled as "latest" without an owner filter; long-lived SSH keys
shared by the team (use per-person keys or a cloud session manager).

## Automate
- Step 2: security updates daily with a reboot window; an alert when a reboot is pending for more than a week.
- Step 3: playbook runs from CI on merge (staging, then production with approval); scheduled `--check` run to
  report drift.
- Step 4: image build on a schedule and on base-image or role changes; rolling replacement of instances.
- Step 5: managed patch scans daily, installs in maintenance windows, compliance report exported.
- Leave manual on purpose: major OS upgrades (Patch Manager, for example, does not do major versions), first
  bootstrap of the secret manager, break-glass access.

## Where to look
- **In the repo**: `cloud-init*.y*ml`, `user-data*`, `cloud-config*`, files starting with `#cloud-config`,
  `user_data` in `*.tf`; `ansible.cfg`, `site.yml`, `playbook*.y*ml`, `roles/**/tasks/*.yml`, `inventory/**`,
  `group_vars/**`, `host_vars/**`, `requirements.yml`, `.ansible-lint`; `*.pkr.hcl`, `*.pkr.json`;
  `**/unattended-upgrades*`, `50unattended-upgrades`, `20auto-upgrades`; `*.service`, `*.timer`; `sshd_config`
  fragments; `Vagrantfile`; NixOS `configuration.nix` or `flake.nix` with `nixosConfigurations`.
- **Outside the repo** (read-only): `cloud-init status --long`, `cloud-init query userdata` (on the host; check
  for secrets); `systemctl status unattended-upgrades`, `/var/run/reboot-required`, `uname -r` vs installed
  kernel; `ansible-playbook site.yml --check --diff`; `aws ec2 describe-images --owners self`; `aws ssm
  describe-instance-patch-states`; `sshd -T | grep -E 'passwordauthentication|permitrootlogin'`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Host lost (disk, provider incident) | service down, host unreachable | run the rebuild path; restore data; afterwards fix every step that was not in the repo |
| Unattended upgrade broke a service | errors right after the update window | roll back the package or pin it (`Package-Blacklist`), add a staging host that updates a day earlier |
| Pending reboot for weeks | `/var/run/reboot-required` exists | schedule a reboot window; stagger across hosts behind the load balancer |
| Ansible run half-applied | play failed mid-way | re-run (idempotent); fix the failing task; never fix by hand |
| Image pipeline stale | newest image weeks old, CVEs on the base | rebuild and roll; alert on image age |
| Secret in user-data | found by `cloud-init query` or a scan | rotate it; move to a secret manager fetched at boot |

## Cost levers
- Immutable images cost build minutes and image storage per region: keep few images and delete old ones.
- Managed patch services are often free or cheap per node on their own cloud but bill for adjacent services
  (logs, config recorders): to verify per cloud.
- Fewer, bigger hosts mean less to patch; a PaaS removes host patching entirely at a higher unit price; compare
  the hours spent patching against that price.

## Sources
- [cloud-init introduction](https://docs.cloud-init.io/en/latest/explanation/introduction.html) · Canonical · boot stages, datasources, first-boot configuration (read 2026-12-04)
- [Ubuntu automatic updates](https://ubuntu.com/server/docs/how-to/software/automatic-updates/) · Canonical · enabled by default, security only, reboot off by default, dry-run (read 2026-12-04)
- [Ansible introduction](https://docs.ansible.com/ansible/latest/getting_started/introduction.html) · Ansible · agentless, SSH, idempotent (read 2026-12-04)
- [Ansible check and diff mode](https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_checkmode.html) · Ansible · `--check`, `--diff`, limitations, `diff: false` (read 2026-12-04)
- [ansible-pull](https://docs.ansible.com/ansible/latest/cli/ansible-pull.html) · Ansible · pull mode from Git (read 2026-12-04)
- [Ansible Lint](https://docs.ansible.com/projects/lint/) · Ansible · linting playbooks, roles, collections (read 2026-12-04)
- [Packer introduction](https://developer.hashicorp.com/packer/docs/intro) · HashiCorp · identical machine images from one config (read 2026-12-04)
- [Packer Ansible provisioner](https://developer.hashicorp.com/packer/integrations/hashicorp/ansible/latest/components/provisioner/ansible) · HashiCorp · runs ansible-playbook from the build host over SSH (read 2026-12-04)
- [Packer LICENSE](https://github.com/hashicorp/packer/blob/main/LICENSE) · HashiCorp · BSL 1.1 since 1.10.0 (read 2026-12-04)
- [AWS Systems Manager Patch Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/patch-manager.html) · AWS · baselines, scan vs install, compliance reports, no major OS upgrades (read 2026-12-04)
