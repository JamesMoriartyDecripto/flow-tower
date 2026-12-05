# RUN-K8S · Do we need Kubernetes, and if so what is the minimum good setup?

- **Area**: runtime
- **Owner**: runtime
- **Related checks**: DOP11, DOP20, DOP28, DOP38, DOP42
- **Last checked**: 2026-12-04

## Short answer
Most teams with one to a handful of services do **not** need Kubernetes: a PaaS, a serverless container
service or a managed container service (ECS, Cloud Run, Container Apps) gives deploys, scaling and TLS with
less to run ([RUN-WHERE](RUN-WHERE.md)). Kubernetes pays off when **many services and teams** share one
platform, **portability across clouds or on-premises** is a requirement, or the team **already runs it well**.
If you adopt it, use a **managed control plane** (GKE, EKS, AKS) or an autopilot mode, keep **at least two
people** able to operate it, and start from the minimum below: requests and limits, three kinds of probes,
PodDisruptionBudgets, one namespace per app and environment with Pod Security `restricted`, least-privilege
RBAC, default-deny network policies, manifests in Git (Kustomize or Helm), Gateway API for ingress, and an
upgrade plan: Kubernetes ships about three minors a year, each patched about a year upstream (14 months in
EKS standard support), so plan at least one upgrade a year, usually two.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 0 | **No orchestrator**: PaaS, Cloud Run, Container Apps, ECS Express Mode | 1-10 services | see [RUN-WHERE](RUN-WHERE.md) | developers | days |
| 1 | **Light orchestration**: Kamal or Compose on VMs; HashiCorp Nomad (containers and plain binaries) | VM shop, few services, no platform team | the VMs | Linux + Docker; Nomad needs its own cluster skills | days-weeks |
| 2 | **Single-node or small k3s** (a fully compliant Kubernetes distribution in one binary under 100 MB, SQLite by default) | edge, on-prem, labs, a team learning Kubernetes; not for `99.9%` on one node | VM: 10-50 | 1 person with Kubernetes basics | days |
| 3 | **Managed Kubernetes, autopilot mode**: GKE Autopilot, EKS Auto Mode, AKS Automatic | Kubernetes is a requirement but no one wants to run nodes | cluster fee about $73 (GKE, EKS) + pods/nodes + mode fee | 1-2 people | weeks |
| 4 | **Managed Kubernetes, standard**: EKS, GKE Standard, AKS Standard tier, with node pools you run | many services, special hardware, a platform team | $73 per cluster + nodes + load balancers + observability; production usually 2+ clusters (prod, non-prod) | 2+ people on call, Kubernetes + Terraform | months |
| 5 | **Self-run Kubernetes** (kubeadm, RKE2, Talos, OpenShift) on-prem or bare metal | regulated on-prem, data sovereignty, big steady fleets | hardware + people | a platform team (3+) | months |

Fees read 2026-12-04: EKS $0.10 per cluster-hour in standard support (14 months per version), $0.60 in
extended support; EKS Auto Mode adds a per-instance fee (AWS example: about 12% on top of EC2). GKE $0.10 per
cluster-hour, with a $74.40 monthly credit per billing account (one zonal or Autopilot cluster), $0.60 in
extended support. Autopilot general-purpose Pods bill $0.0445 per vCPU-hour and $0.0049225 per GiB-hour in
us-central1 ($0.049 and $0.0054202 in europe-west1). AKS Free tier has no control-plane fee and no SLA and is "not meant to run at scale (>10
nodes)"; Standard and Premium prices are in the Azure calculator (to verify).

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 0 | a cluster is weeks of work with no user value |
| Tier 1 · first customers | 0 (1 if on VMs) | same; spend the time on backups and alerts |
| Tier 2 · growth | 0 or managed container service; 3 only if 10+ services or the team knows Kubernetes, and at least two people can operate it on call | measured reliability without a platform team |
| Tier 3 · enterprise or regulated | 4 (or 5 on-prem) if a platform team exists; otherwise a managed container service | policy as code, audit logs, network isolation; Kubernetes adds controls but also attack surface |
| `skills` includes Kubernetes and a platform team exists | 3 or 4 | use what the team runs well |
| `ops: 0` | 0 | nobody to upgrade the cluster once or twice a year |
| `lock-in: avoid` | 0 or 1 with portable images, or 3-4 | Kubernetes is portable, but so is a container image on any container service |

## Move up when
- **More than about 10 services or 3 teams** need the same deploy, scaling, secrets and network rules, and
  per-service platform config is being copied by hand. The numbers are engineering judgement.
- **A contract requires running on the customer's or several clouds**, or on-premises.
- **Workloads need features container services lack**: GPUs with custom scheduling, sidecars, operators for
  stateful software, custom autoscaling on queue depth (KEDA also runs on Container Apps).
- **The managed container service bill or limits** block you (quotas, per-task pricing at steady high load) and
  the team can operate nodes.
- From step 3 to 4: node-level control needed (DaemonSets, special kernels, Spot pools) and two people on call.

## Do not adopt when
- **One to a few services and no one who has run a cluster in production**. Use step 0.
- **To learn it on production**. Learn on k3s or kind, ship on a PaaS.
- **One node for `99.9%`**: a single-node cluster is a single point of failure with more moving parts.
- **Self-run control plane (step 5) in the cloud** when managed is available: etcd backups, HA control plane on
  three machines and upgrades become your job.
- **A cluster per microservice or per developer**: each cluster has a fee, add-ons and upgrades. Use
  namespaces.
- **New ingress-nginx installs**: the project was retired in March 2026 (no releases or security fixes); use a
  Gateway API implementation or another maintained controller.

## Minimum good setup
Per app, one namespace per environment, labelled for Pod Security Admission:
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: api-prod
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/warn: restricted
    pod-security.kubernetes.io/audit: restricted
```

Deployment essentials (illustrative sizes; measure, then set):
```yaml
spec:
  replicas: 2                      # at least 2 for any availability promise
  strategy: { rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } }
  template:
    spec:
      automountServiceAccountToken: false   # unless the app calls the Kubernetes API
      terminationGracePeriodSeconds: 30     # default 30; the app drains on SIGTERM within it
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }   # GKE Autopilot applies it to every workload already
      topologySpreadConstraints:
        - { maxSkew: 1, topologyKey: topology.kubernetes.io/zone, whenUnsatisfiable: ScheduleAnyway,
            labelSelector: { matchLabels: { app: api } } }
      containers:
        - name: api
          image: REGISTRY/api@sha256:<digest>
          ports: [{ containerPort: 3000 }]
          resources:
            requests: { cpu: 250m, memory: 256Mi }
            limits:   { memory: 512Mi }        # memory limit yes; CPU limit only if you want throttling
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
          startupProbe:   { httpGet: { path: /livez, port: 3000 }, periodSeconds: 5, failureThreshold: 30 }
          livenessProbe:  { httpGet: { path: /livez, port: 3000 }, periodSeconds: 10, failureThreshold: 3 }
          readinessProbe: { httpGet: { path: /readyz, port: 3000 }, periodSeconds: 5 }
          lifecycle: { preStop: { sleep: { seconds: 5 } } }   # endpoints removal races SIGTERM
```
- **Requests** drive scheduling and HPA CPU percentages (no request, no CPU autoscaling). **Memory limits** are
  enforced by OOM kill; **CPU limits** by throttling, which raises latency.
- **Liveness checks only the process** (a deadlock); dependencies go in readiness. The Kubernetes docs warn
  that wrong liveness probes cause cascading restarts under load. Startup probes replace long
  `initialDelaySeconds`. Kubernetes ignores the Dockerfile `HEALTHCHECK`.
- The `preStop` `sleep` action needs a recent Kubernetes version; on older clusters use an `exec` sleep if the
  image has a shell (to verify for your version).

PodDisruptionBudget, so node drains and upgrades keep capacity (it does not limit rolling updates or protect
against node failure):
```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api, namespace: api-prod }
spec:
  maxUnavailable: 1
  unhealthyPodEvictionPolicy: AlwaysAllow
  selector: { matchLabels: { app: api } }
```
Dangerous: `minAvailable` equal to `replicas` blocks every drain and every cluster upgrade.

Network policy, default deny then allow what is needed (only works if the CNI enforces policies: Calico,
Cilium, Antrea, or the cloud's dataplane; otherwise it silently does nothing):
```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: api-prod }
spec: { podSelector: {}, policyTypes: [Ingress, Egress] }
```
Then allow ingress from the gateway namespace, egress to DNS and to the database.

RBAC: people get namespace-scoped `RoleBinding`s; nobody uses `cluster-admin` day to day or sits in
`system:masters`; no wildcards; CI deploys with a namespace-scoped service account through OIDC/workload
identity, not a kubeconfig secret. `get`, `list` or `watch` on Secrets reveal their contents.

Manifests: **Kustomize** (built into `kubectl apply -k`) with `base/` and `overlays/{staging,prod}` for your
own apps; **Helm** (v4 is current) for third-party software and when you publish a chart. Render and diff in
CI (`kubectl kustomize`, `helm template`), apply from CI or a GitOps controller (Argo CD, Flux).

Ingress: **Gateway API** (`Gateway` + `HTTPRoute`) with a maintained implementation, or the cloud's
gateway/load balancer controller; TLS with cert-manager or the cloud's certificates.

Cluster level: control plane on a supported version (Kubernetes keeps the three newest minors, about a year
of patches each: 1.35-1.37 on 2026-12-04), at least two nodes across zones, cluster autoscaler or Karpenter
or autopilot, Metrics Server for HPA, audit logs on, secrets encrypted at rest (KMS), node images
auto-updated, etcd backups if self-run.

## Automate
- Manifests in Git, validated in CI (`kubeconform` or `kubectl apply --dry-run=server` on staging, `kube-linter`
  or Polaris, `helm lint`); deploy from CI or GitOps; image tags by digest.
- Policy as code from tier 3: Kyverno or Gatekeeper (require requests, non-root, digests, no `latest`).
- Node and add-on updates via the managed service's release channels and maintenance windows.
- Leave manual on purpose: control-plane minor upgrades (read the deprecation notes, upgrade staging first),
  deleting namespaces or PVCs, restoring etcd or Velero backups.

## Where to look
- **In the repo**: `k8s/**`, `deploy/**`, `manifests/**`, `kustomization.yaml`, `base/`, `overlays/`,
  `Chart.yaml`, `values*.yaml`, `templates/*.yaml`, `helmfile.yaml`, `skaffold.yaml`, `Tiltfile`,
  YAML with `apiVersion:` + `kind: Deployment|StatefulSet|Ingress|HTTPRoute|Gateway|NetworkPolicy|
  PodDisruptionBudget|HorizontalPodAutoscaler`, Argo CD `Application`, Flux `Kustomization`/`HelmRelease`,
  `*.tf` with `aws_eks_cluster`, `google_container_cluster`, `azurerm_kubernetes_cluster`, `k3s` install
  scripts, `*.nomad.hcl`. Flags: containers without `resources.requests`, no `readinessProbe`, `image:` without
  digest or with `latest`, `runAsUser: 0`/`privileged: true`, `hostPath`, `ClusterRoleBinding` to
  `cluster-admin`, `ingressClassName: nginx`, `ingress-nginx` charts.
- **Outside the repo** (read-only): `kubectl version`, `kubectl get nodes -o wide`, `kubectl get ns --show-labels`,
  `kubectl get deploy,pdb,hpa,networkpolicy -A`, `kubectl top pods -A`,
  `kubectl get pods -A --selector app.kubernetes.io/name=ingress-nginx`, `kubectl auth can-i --list
  --as=system:serviceaccount:NS:SA`, `kubectl get clusterrolebindings -o wide`, `helm list -A`;
  `aws eks describe-cluster`, `gcloud container clusters describe`, `az aks show`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| `CrashLoopBackOff` | pod restarts, rising back-off | `kubectl logs --previous`, `kubectl describe pod`; roll back with `kubectl rollout undo` |
| `OOMKilled` | last state `OOMKilled` | raise the memory limit one step, then fix the leak |
| Pods `Pending` | `FailedScheduling` events | requests larger than any node, quota, or autoscaler limit; check `kubectl describe` |
| Liveness restart storm under load | many restarts at peak | relax or remove liveness, keep readiness; scale out |
| Drain or upgrade stuck | `Cannot evict pod` | a PDB with zero allowed disruptions; scale up or fix the PDB |
| Version end of life | provider notice; extended support fee (EKS/GKE $0.60 per cluster-hour) | upgrade one minor at a time, staging first |
| Ingress controller unmaintained | ingress-nginx retired March 2026 | plan the move to Gateway API (ingress2gateway helps convert) |
| Image pull errors | `ImagePullBackOff` | registry auth, rate limits, wrong digest |

## Cost levers
- Requests set from measured use (Vertical Pod Autoscaler in recommendation mode, `kubectl top`); idle
  requests are the main waste.
- Autopilot modes bill pod requests, not nodes: good when utilisation would be low.
- Spot or preemptible node pools for stateless and batch; ARM nodes.
- Fewer clusters: namespaces for environments that do not need isolation; delete preview environments.
- Stay on supported versions: extended support costs 6x the standard cluster fee on EKS and GKE.
- Load balancers per Service add up: share one Gateway.

## Sources
- [Autopilot security](https://docs.cloud.google.com/kubernetes-engine/docs/concepts/autopilot-security) · Google Cloud · `RuntimeDefault` seccomp on all workloads, release channel and auto-upgrades always on (read 2026-12-05)
- [Production environment](https://kubernetes.io/docs/setup/production-environment/) · Kubernetes · HA control plane on 3 machines, etcd backups, managed options (read 2026-12-04)
- [Resource management for pods and containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) · Kubernetes · requests, limits, OOM kill, throttling (read 2026-12-04)
- [Liveness, readiness and startup probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) · Kubernetes · probe roles and the cascading-failure warning (read 2026-12-04)
- [Pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/) · Kubernetes · 30 s grace period, SIGTERM then SIGKILL, preStop (read 2026-12-04)
- [Disruptions](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/) · Kubernetes · PDB scope, unhealthyPodEvictionPolicy (read 2026-12-04)
- [Network policies](https://kubernetes.io/docs/concepts/services-networking/network-policies/) · Kubernetes · non-isolated by default, needs a plugin that enforces it (read 2026-12-04)
- [RBAC good practices](https://kubernetes.io/docs/concepts/security/rbac-good-practices/) · Kubernetes · least privilege, token automount, Secrets list/watch (read 2026-12-04)
- [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/) · Kubernetes · privileged, baseline, restricted (read 2026-12-04)
- [Pod Security Admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/) · Kubernetes · namespace labels and modes (read 2026-12-04)
- [Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/) · Kubernetes · needs Metrics Server and requests (read 2026-12-04)
- [Kubernetes releases](https://kubernetes.io/releases/) · Kubernetes · maintained minors 1.35-1.37, about a year of patches (read 2026-12-04)
- [Ingress NGINX retirement](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/) · Kubernetes SIG Network · retired March 2026, migrate to Gateway API (read 2026-12-04)
- [Gateway API](https://gateway-api.sigs.k8s.io/docs/) · Kubernetes SIG Network · GatewayClass, Gateway, HTTPRoute (read 2026-12-04)
- [Kustomize with kubectl](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/) · Kubernetes · `kubectl apply -k`, generators (read 2026-12-04)
- [Helm docs](https://helm.sh/docs/) · Helm · Helm 4 current (read 2026-12-04)
- [K3s](https://docs.k3s.io/) · K3s project · single binary under 100 MB, SQLite default, etcd/MySQL/Postgres (read 2026-12-04)
- [Nomad documentation](https://developer.hashicorp.com/nomad/docs) · HashiCorp · scheduler for services and batch (read 2026-12-04)
- [Amazon EKS pricing](https://aws.amazon.com/eks/pricing/) · AWS · standard and extended support fees, Auto Mode fee (read 2026-12-04)
- [GKE pricing](https://cloud.google.com/kubernetes-engine/pricing) · Google Cloud · management fee, $74.40 credit, extended support, Autopilot Pod rates (read 2026-12-05)
- [AKS pricing](https://azure.microsoft.com/en-us/pricing/details/kubernetes-service/) · Microsoft · tiers, Free tier not for more than 10 nodes (read 2026-12-04)
- [Simplicity, Site Reliability Engineering](https://sre.google/sre-book/simplicity/) · Google SRE book · cut accidental complexity (read 2026-12-04)
