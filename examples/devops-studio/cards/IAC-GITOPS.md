# IAC-GITOPS · Should deploys be pulled by an agent from Git (GitOps), or pushed by CI?

- **Area**: iac
- **Owner**: release
- **Related checks**: DOP05, DOP14, DOP17, DOP18, DOP20
- **Last checked**: 2026-12-04

## Short answer
For most small teams, **push-based CD from CI** is the default: the pipeline builds, tests and deploys with
short-lived OIDC credentials where the target supports them (otherwise a deploy-scoped platform token in the
environment's secrets), behind a protected environment for production. **GitOps (Argo CD or Flux)** pays off
when you already run **Kubernetes** and have several clusters, environments or teams, when CI must not hold
production credentials, or when drift on the cluster must be corrected automatically. Without Kubernetes, the
pull model is a timer on the host running `git pull` + `docker compose up` or `ansible-pull`, worth it only
for fleets or hosts CI cannot reach. What changes the answer: `skills` (Kubernetes or not) and `regulated`.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Manual deploy from a runbook (`ssh` + script, `git pull`, platform CLI) with the revision recorded | tier 0, one host or PaaS | 0 | one person | an hour |
| 2 | **Push from CI**: workflow deploys on merge, OIDC to the cloud (or a deploy-scoped platform token), production behind an environment with a recorded go | tier 1-2, any runtime (PaaS, VM, containers, Kubernetes) | CI minutes | CI, the runtime | a day |
| 3 | Host-side pull without Kubernetes: systemd timer or `ansible-pull` reconciles a host from a Git repo or a pinned image tag | hosts behind NAT/firewall CI cannot reach, edge fleets, many identical VMs | 0 | Linux, systemd, Ansible | days |
| 4 | **GitOps on Kubernetes, one cluster**: Flux or Argo CD watches a config repo, CI only builds and updates the image tag in Git | Kubernetes already in use (see [RUN-K8S](RUN-K8S.md)), 1 cluster, a few apps | controllers' CPU/RAM on the cluster; a few tens of dollars (illustrative) | Kubernetes, Kustomize or Helm | 1-2 weeks |
| 5 | **GitOps multi-cluster / multi-tenant**: Argo CD ApplicationSets or Flux multi-tenancy, HA install, SSO, RBAC, notifications | several clusters, regions or teams; tier 2-3 | HA Argo CD needs at least three nodes; or a managed Argo CD/Flux offering (price to verify) | platform team | weeks to months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 or 2 | anything automated beats a cluster controller you do not need |
| Tier 1 · first customers | 2; the production go is a recorded go (PR comment or issue, DOP18 manual form) unless the repo is public or on GitHub Enterprise | one pipeline, one place to look; OIDC where the target supports it, otherwise a deploy-scoped token in the environment's secrets |
| Tier 2 · growth, on Kubernetes | 4 | config repo as the record of what runs; drift self-heals; rollback is a git revert |
| Tier 2 · growth, not on Kubernetes | 2 (3 for unreachable hosts) | Argo CD and Flux are Kubernetes controllers; do not adopt Kubernetes to get GitOps |
| Tier 3 · enterprise or regulated, on Kubernetes | 5 | separation of duties: CI never holds cluster-admin, every change is a reviewed commit, the cluster reports drift |
| Tier 3 · regulated, not on Kubernetes | 2 with protected environments and audit logs | DOP18 is met with required reviewers (GitHub Enterprise for private repos) and run history; GitOps is not required by any frame |
| `ops: 0` | 2, or the PaaS's built-in Git deploy | a GitOps controller is one more system to upgrade and debug |

## Move up when
- **Kubernetes is already the runtime and someone runs `kubectl apply` by hand** or from laptops: step 4.
- **CI holds a kubeconfig with cluster-admin** and a security review flags it: step 4; the controller in the
  cluster pulls, CI only writes to Git.
- **More than ~2 clusters or ~20 apps** (illustrative) and environments drift apart: step 5 (ApplicationSets,
  Flux Kustomization overlays).
- **Out-of-band changes on the cluster were found twice** (someone edited a Deployment live): enable automated
  sync with self-heal and prune.
- **Hosts CI cannot reach** (customer sites, edge, private networks): step 3.

## Do not adopt when
- **No Kubernetes**: Argo CD and Flux manage Kubernetes resources; running a cluster just to host them is the
  wrong trade. Use push from CI.
- **One app, one environment, one developer**: the controller, its repo layout and its upgrades cost more than
  `deploy.yml`.
- **Database migrations and one-off jobs need ordering** you have not designed: GitOps reconciles desired state,
  it does not run imperative steps by itself; design sync hooks/waves or keep migrations in CI (DOP19).
- **Secrets would end up in the config repo**: do not adopt until you have External Secrets, Sealed Secrets or
  SOPS in place.
- **Image auto-update writing straight to production**: keep automation to non-production, promote to production
  by a reviewed PR.

## Minimum good setup
**Push from CI (step 2):**
- Deploy job on the default branch only, `permissions` minimal, `id-token: write` for OIDC where the target
  supports it, otherwise a deploy-scoped platform token in the environment's secrets (DOP04, DOP05).
- Production behind a GitHub/GitLab environment (DOP18). GitHub required reviewers on private repos need
  Enterprise (Free, Pro and Team: public repos only); below that, a recorded go (PR or issue) is the manual form; the deploy records the commit
  and image digest (DOP14).
- Same artifact promoted from staging to production; never rebuild for production (DOP17).

**Host pull without Kubernetes (step 3), illustrative:**
```ini
# /etc/systemd/system/app-sync.timer -> runs app-sync.service every 5 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
# app-sync.service: ExecStart=/usr/local/bin/app-sync (git fetch; checkout a signed tag;
# docker compose pull && docker compose up -d), with a lock so runs never overlap
```
`ansible-pull` does the same with a playbook from Git (run from cron; prevent concurrent runs).

**GitOps on Kubernetes (step 4-5):**
- Two repos or two folders: app code (CI builds and pushes an image by digest) and **config** (Kustomize or Helm
  values per environment). CI updates the tag in the config repo by PR; the controller syncs.
- Follow the OpenGitOps principles: declarative, versioned and immutable, pulled automatically, continuously
  reconciled.
- Argo CD: narrow its RBAC from the default cluster-admin to the namespaces it manages; SSO instead of the local
  `admin`; disable `/swagger-ui` if exposed; TLS for Redis if needed; HA install (3+ `argocd-server` replicas,
  three nodes) at step 5; enable `prune` and `selfHeal` only once the repo is the full truth.
- Flux: bootstrap from the config repo, one `Kustomization` per environment, multi-tenancy via service account
  impersonation, notification-controller to alert on failed reconciliations.
- Secrets: External Secrets Operator, Sealed Secrets or SOPS; never plain `Secret` manifests in Git.
- **Dangerous defaults**: Argo CD's default cluster-admin role; auto-sync with prune pointing at a branch anyone
  can push to; image automation writing to the production branch.

## Automate
- Step 2: build, test, deploy staging on merge, production after a recorded go; post-deploy `/readyz` check and rollback.
- Step 4-5: image tag bumps by PR (Renovate, Flux image automation or Argo CD Image Updater) for non-production;
  alerts on `OutOfSync`/`Degraded` or failed reconciliation to the on-call channel.
- Leave manual on purpose: production promotion PR approval, controller upgrades (read release notes), disabling
  auto-sync during an incident.

## Where to look
- **In the repo**: `.github/workflows/*deploy*.y*ml`, `environment:` keys, `.gitlab-ci.yml` `environment`;
  Argo CD: `kind: Application`, `kind: ApplicationSet`, `kind: AppProject`, `argocd-*.yaml`; Flux:
  `flux-system/`, `gotk-components.yaml`, `gotk-sync.yaml`, `kind: Kustomization` with
  `kustomize.toolkit.fluxcd.io`, `kind: HelmRelease`, `kind: GitRepository`, `kind: ImagePolicy`;
  `kustomization.yaml`, `Chart.yaml`, `values-*.yaml`; `*.sops.yaml`, `.sops.yaml`, `kind: SealedSecret`,
  `kind: ExternalSecret`; host pull: `*.timer` units, `ansible-pull` in cron or scripts.
- **Outside the repo** (read-only): `argocd app list`, `argocd app get <app>` (sync and health);
  `flux get kustomizations -A`, `flux get helmreleases -A`; `kubectl get applications -A`; CI deploy history
  (`gh run list --workflow deploy.yml`); `systemctl list-timers`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Sync stuck or failing | `OutOfSync`/`Degraded`, Flux `Ready=False` | read the controller events; a bad manifest is fixed by a revert commit, not `kubectl edit` |
| Someone hot-fixed live during an incident | self-heal reverts it, or drift stays | pause auto-sync for that app, then commit the fix |
| Controller out of memory (large monorepo, many apps) | repo-server or application-controller OOMKilled | set `GOMEMLIMIT` near 80-90 % of the limit, raise limits, shard controllers, split the repo |
| Bad image promoted | health checks fail after sync | `git revert` the tag bump in the config repo; the controller rolls back |
| Push pipeline holds stale credentials | deploy fails on auth | OIDC trust policy scoped to repo and environment; no long-lived keys |
| Host timer overlaps or stops | two runs at once, or no recent run | lock in the script; alert on the timer's last success (DOP36) |

## Cost levers
- Push CD costs CI minutes only. GitOps costs controller resources on every cluster plus the people to run it;
  share one Argo CD across clusters instead of one per cluster when tenancy allows.
- Repo layout drives controller memory: avoid one huge monorepo with hundreds of apps on one repo-server.
- Managed Argo CD/Flux offerings trade a subscription for upgrades and HA you would otherwise run (prices to verify).

## Sources
- [OpenGitOps principles](https://opengitops.dev/) · OpenGitOps (CNCF) · declarative, versioned and immutable, pulled automatically, continuously reconciled (read 2026-12-04)
- [Argo CD overview](https://argo-cd.readthedocs.io/en/stable/) · Argo Project · Kubernetes controller, OutOfSync, supported manifest formats (read 2026-12-04)
- [Argo CD security](https://argo-cd.readthedocs.io/en/stable/operator-manual/security/) · Argo Project · cluster credentials, default cluster-admin role, RBAC narrowing, swagger-ui, Redis TLS (read 2026-12-04)
- [Argo CD high availability](https://argo-cd.readthedocs.io/en/stable/operator-manual/high_availability/) · Argo Project · three nodes, replicas, OOM mitigation, monorepo limits (read 2026-12-04)
- [Argo at CNCF](https://www.cncf.io/projects/argo/) · CNCF · Graduated 2022-12-06 (read 2026-12-04)
- [Flux documentation](https://fluxcd.io/flux/) · Flux (CNCF Graduated) · controllers, image automation, Kubernetes-focused (read 2026-12-04)
- [Flux security](https://fluxcd.io/flux/security/) · Flux · RBAC, impersonation for multi-tenancy (read 2026-12-04)
- [ansible-pull](https://docs.ansible.com/ansible/latest/cli/ansible-pull.html) · Ansible · pull model from Git, cron, no concurrent runs (read 2026-12-04)
- [OpenID Connect in GitHub Actions](https://docs.github.com/en/actions/concepts/security/openid-connect) · GitHub · short-lived credentials for push deploys (read 2026-12-04)
