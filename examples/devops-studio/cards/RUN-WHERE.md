# RUN-WHERE · Where do we run the web app or API?

- **Area**: runtime
- **Owner**: runtime
- **Related checks**: DOP11, DOP17, DOP28, DOP38, DOP42
- **Last checked**: 2026-12-04

## Short answer
Default for most small teams: a **managed platform (PaaS)** that runs a container or a buildpack from the repo
(Render, Fly.io, Railway, Heroku, Google Cloud Run, Azure Container Apps, Amazon ECS Express Mode). It gives
TLS, restarts, rolling deploys and logs with zero ops people. Choose **one VM or VPS** instead when the budget
is `<100` and someone in the team runs Linux well, or the workload needs a long-running stateful process the
PaaS charges a lot for. Go to a **managed container service** (ECS on Fargate, Cloud Run with private
networking) when the company already lives in one cloud, and to **Kubernetes** only on the signals in
[RUN-K8S](RUN-K8S.md). Serverless functions fit spiky, short, event-driven work, not a chatty API with
long connections. This card is the router for the runtime: the VM steps in other cards (systemd, a host
proxy, cloud-init, SSH) apply only if this card chose a VM (step 3-4).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | **PaaS from the repo**: Render, Railway, Fly.io, Heroku, DigitalOcean App Platform; a framework's own cloud (Vercel for Next.js, Laravel Cloud, FastAPI Cloud) when the repo already deploys there | 1-3 services, `tiny`-`small` load, no ops people, deadline `days` | 5-60 per service (list prices below) | any developer; no Linux needed | hours |
| 2 | **Serverless containers in a big cloud**: Cloud Run, Azure Container Apps, ECS Express Mode (it runs on Fargate and creates the load balancer and network for you; step 5 is ECS on Fargate you configure yourself; AWS App Runner is closed to new customers) | already on that cloud, scale to zero wanted, IAM and private network to a managed DB | 0 (free grants) to a few hundred | one person who knows the cloud's IAM | days |
| 3 | **One VM or VPS** with systemd or Docker Compose (Hetzner, DigitalOcean, OVHcloud, EC2, Compute Engine), optionally deployed with Kamal | budget `<100`, Linux skills in the team, steady load, stateful process (websockets, queues) | 5-50 for a small VM | one person who owns patching, TLS, backups ([RUN-PROCESS](RUN-PROCESS.md)) | days |
| 4 | **Two or more VMs behind a load balancer**, image or package based | `99.9%` on a VM estate, no Kubernetes skills | 50-500 | `99.9%` around the clock needs redundancy that heals without a human (two VMs behind a health-checked load balancer, managed HA database) plus a business-hours promise, or a staffed rotation ([PROC-TEAM](PROC-TEAM.md)); never one part-time person | weeks |
| 5 | **Managed container service**: Amazon ECS on Fargate, Cloud Run with VPC, Azure Container Apps dedicated plan | several services, one cloud, compliance needs that cloud's controls | 100-5,000 | 1-2 people who know the cloud and Terraform | weeks |
| 6 | **Managed Kubernetes**: EKS, GKE, AKS (or self-run k3s) | many services and teams, portability is a requirement, a platform team exists | cluster fee about 73 per cluster (EKS, GKE) plus nodes, ingress, observability | at least 2 people able to run it on call | months ([RUN-K8S](RUN-K8S.md)) |
| side | **Functions**: AWS Lambda (incl. Lambda Web Functions), Cloud Run functions, Azure Functions | spiky, short, event-driven, glue | often within the free tier at `tiny` load | developer with the cloud's IAM | days |
| side | **Static frontend** (SPA or static site): Vercel, Netlify, Cloudflare Pages (Cloudflare now says to start new sites on Workers), or a private bucket plus CDN (S3 with CloudFront origin access control) | the frontend is static files that call the API; preview builds per pull request wanted | free tiers exist; check each plan's limits and commercial-use terms (to verify) | any frontend developer | hours |

List prices read 2026-12-04 and 2026-12-05 (USD unless noted, may change; check before quoting):
- **Render**: web services from $7 (0.5 CPU, 512 MB) and $25 (1 CPU, 2 GB) per month; workspace Hobby $0
  (7-day logs, 2 custom domains, 5 GB bandwidth), Pro $25/month (14-day logs, 15 domains, 25 GB), Scale $499
  (30-day logs); retention is fixed by plan, so stream logs out to keep them longer. TLS and the HTTP-to-HTTPS
  redirect are automatic. `RENDER_GIT_COMMIT` is set at build and run time for Git-backed services
  (prebuilt-image services: not documented).
  Free web services spin down after 15 minutes idle and take about a minute to wake; free Postgres expires
  after 30 days. Not for real users.
- **FastAPI Cloud**: Hobby free, Pro $20 per team per month plus compute; hosted in the US, with no published
  regions or DPA, so not for EU personal data until a DPA is signed.
- **Fly.io**: shared-cpu-1x 256 MB $2.19, 1 GB $6.70, performance-1x 2 GB $33 per month (iad/ewr, billed per
  second); volumes $0.15/GB-month.
- **Railway**: Hobby $5/month, Pro $20/workspace including usage of the same amount; about $20 per vCPU-month
  and $10 per GB RAM-month. Free services sleep after 5-10 minutes without outbound traffic.
- **Heroku**: Basic dyno $7, Standard-1X $25, Standard-2X $50 per month. New Enterprise contracts are limited
  since February 2026; self-serve sign-up continues and the platform still ships features (Postgres Advanced,
  Cloud Native Buildpacks, static apps), per Heroku's post updated 2026-12-04.
- **Google Cloud Run**: request-based $0.000024 per vCPU-second, $0.0000025 per GiB-second, $0.40 per million
  requests; free tier 180,000 vCPU-s, 360,000 GiB-s and 2 million requests per month. Default concurrency 80
  per instance, up to 1,000.
- **Azure Container Apps**: free grant 180,000 vCPU-s, 360,000 GiB-s and 2 million requests per subscription
  per month; rates only in the calculator (to verify per region).
- **AWS**: App Runner is closed to new customers; AWS points to **ECS Express Mode** (no extra
  charge; you pay Fargate, an ALB and logs). Fargate Linux/x86 $0.04048 per vCPU-hour and $0.004445 per
  GB-hour in us-east-1 ($0.04656 and $0.00511 in eu-central-1). The ALB adds $0.0225 per hour plus $0.008 per
  LCU-hour (us-east-1).
- **Lambda**: $0.20 per million requests, $0.0000166667 per GB-second, 1M requests and 400,000 GB-s free per
  month; timeout up to 30 minutes, 6 MB synchronous payload.
- **Hetzner Cloud**: from €5.49/month excluding VAT (CPX02, 1 vCPU, 1 GB, Helsinki; plan details to verify);
  CX23 (2 vCPU, 4 GB, to verify) from €5.99. Availability varies; check before quoting: on 2026-12-04 the
  cost-optimized plans showed as unavailable. Alternatives: DigitalOcean (Basic Droplet from $4, 1 vCPU,
  512 MiB), OVHcloud VPS (price to verify).

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 (paid smallest instance, not the free tier, if anyone outside the team uses it) | ship in days; the free tiers sleep and free databases expire |
| Tier 1 · first customers | 1, or 3 if budget `<100` and Linux skills; real data in a managed database apart from the app host (self-run only with budget `<100`, Linux skills and a tested restore, [COST-TCO](COST-TCO.md)); production a separate app or team on the PaaS, or a separate project or account on a hyperscaler | restarts, TLS and deploys handled; a VM is cheaper but someone must own patching and backups |
| Tier 2 · growth | 2 or 5 in the cloud the team knows; 4 if they are a VM shop; 6 only per the tier 2 row of [RUN-K8S](RUN-K8S.md); production in separate accounts with separate credentials | private networking, IAM, autoscaling and several services without a platform team |
| Tier 3 · enterprise or regulated | 5 (or 6 if a platform team already runs Kubernetes) in an approved cloud region | audit logs, IAM, private networking, data residency and the provider's attestations (SOC 2, ISO 27001, PCI) |
| No ops people (`ops: 0`) | 1 or 2 | nobody to patch a VM or upgrade a cluster |
| `data: sensitive` or GDPR special data | 2 or 5 in a chosen region, with a DPA from the provider | region choice, private DB access, audit logs; check the PaaS offers EU regions and a DPA |
| `lock-in: avoid` | 1 or 3 with a container image as the artifact | the same image runs on any PaaS, VM or cluster; avoid provider-specific build packs and functions |
| `load: large` or long-lived connections | 3-5, not functions | function timeouts, payload caps and per-request pricing hurt |

## Move up when
- **The PaaS bill passes the cost of a VM plus half a day a month of someone's time** (for example several
  services at $85+ each): move steady services to step 3 or 5. Re-measure after one month.
- **You need private networking** to a managed database or a partner (VPC, private endpoint) that your PaaS
  does not offer: go to step 2 or 5 on the database's cloud.
- **A contract or regulator names a region, an audit log or a certification** the PaaS cannot show: step 5.
- **A single VM is the single point of failure that matters** (`99.9%` promised, or one outage cost a
  customer): step 4 (two VMs and a load balancer) or step 2/5.
- **More than about 10 services or 3 teams deploy independently** and a platform team exists: evaluate step 6
  with [RUN-K8S](RUN-K8S.md). The number is engineering judgement, not a source.

## Do not adopt when
- **Kubernetes for one to three services** with no platform people: the cluster becomes the product. Use step
  1, 2 or 5.
- **Functions for a long-lived API** with websockets, streaming or slow DB connection setup: use a container
  on step 1 or 2.
- **A free tier for real users**: Render free sleeps after 15 minutes, Railway free after 5-10 minutes, Render
  free Postgres is deleted after 30 days plus 14 days grace.
- **A VM with nobody owning it**: unpatched, no backups, certificates expire. Pay for the PaaS instead.
- **A new product on a closed platform**: AWS App Runner is closed to new customers; use ECS Express Mode.

## Minimum good setup
For any step:
- **The artifact is portable**: a container image ([RUN-CONTAINERS](RUN-CONTAINERS.md)) or a versioned package
  with the runtime pinned (DOP39). A PaaS buildpack is fine for tier 0-1; keep a Dockerfile in the repo once
  there are customers so you can leave.
- **Config from the environment** (DOP16), secrets in the platform's secret store, never in the repo.
- **Health routes** `/livez` (the process runs) and `/readyz` (non-2xx when a dependency it needs is down),
  or `/healthz` where the platform takes one combined probe (DOP28), wired to the platform's health check;
  an outside uptime probe as well.
- **Graceful shutdown** on SIGTERM within the platform's stop timeout (DOP38): ECS and Fargate wait 30 s by
  default (`stopTimeout`, up to 120 s on Fargate) before killing the container. Behind a load balancer the
  waits run one after the other: ECS first deregisters the task and waits the target group's deregistration
  delay (300 s by default on an ALB) so requests in flight finish, then sends SIGTERM, then kills after
  `stopTimeout`. Set the delay above the slowest request; it does not have to be below `stopTimeout`.
- **At least two instances** once `availability` is `99.9%` or higher, so a deploy or a crash is not an outage.
- **Staging on the same platform** from the same artifact (DOP17); on a PaaS a preview environment is enough.
- **Region next to the database**: cross-region DB calls add latency to every request.
- **Workers apart from the web process**: queue consumers and schedulers run as their own process type
  (Procfile `worker:`, a Render background worker), scaled on their own and with no inbound traffic; only one
  instance runs the scheduler.
- **A static frontend** goes on the side row (Vercel, Netlify, Cloudflare Pages, bucket plus CDN) with preview
  builds per pull request; the API stays on its own step. Keep the bucket private behind the CDN.

Cloud Run example (request-based, one warm instance, bounded scale):
```bash
gcloud run deploy api --image=REGION-docker.pkg.dev/PROJECT/app/api@sha256:... \
  --region=europe-west1 --min-instances=1 --max-instances=10 --concurrency=80 \
  --cpu=1 --memory=512Mi --no-allow-unauthenticated   # remove the last flag only for a public API
```
Dangerous defaults: `--allow-unauthenticated` on internal services; no `--max-instances` cap (a bug or attack
scales the bill); free tiers for real users.

## Automate
- **Step 1-2**: deploy on merge to main from CI (or the platform's Git integration), preview environments per
  pull request, the platform's health check. Leave the first production promotion of a new service manual.
- **Step 3-4**: provisioning with Terraform or the provider's CLI, deploys with a script or Kamal, OS updates
  with unattended-upgrades; keep OS major upgrades manual.
- **Step 5-6**: everything in Terraform (DOP20), deploys from CI with OIDC where the target supports it, otherwise a
  deploy-scoped platform token in the environment's secrets (DOP05). Leave cluster and database
  major upgrades manual with a runbook.

## Where to look
- **In the repo**: `render.yaml`, `fly.toml`, `railway.json`/`railway.toml`, `Procfile`, `app.json`,
  `app.yaml` (App Engine), `.do/app.yaml`, `service.yaml` with `serving.knative.dev` (Cloud Run),
  `apprunner.yaml`, `vercel.json`, `netlify.toml`, `wrangler.toml`, `config/deploy.yml` (Kamal), `docker-compose*.yml`/`compose*.yaml`, `*.service` units,
  `ecosystem.config.*` (pm2), `serverless.yml`, `template.yaml` (SAM), `host.json` (Azure Functions),
  `*.tf` with `aws_ecs_service`, `google_cloud_run_v2_service`, `azurerm_container_app`,
  `aws_lambda_function`, `aws_eks_cluster`, `google_container_cluster`, `azurerm_kubernetes_cluster`;
  `k8s/`, `charts/`, `kustomization.yaml`.
- **Outside the repo** (read-only): `fly status`, `fly scale show`; `gcloud run services describe NAME
  --region R`; `aws ecs describe-services`, `aws apprunner list-services`; `az containerapp show`;
  `render services list` (Render CLI); `heroku ps -a APP`; on a VM `systemctl status`, `docker ps`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Cold start after scale to zero or a sleeping free tier | first request takes seconds to a minute | set a minimum of one instance (Cloud Run `--min-instances=1`) or leave the free tier |
| Platform incident | the provider's status page, all your services down together | check the status page, post your own status, do not redeploy blindly; for tier 2+ have a written plan for a second region or provider only if the SLO needs it |
| Out of memory | restarts in the platform log, 502/503 | raise memory one size, then find the leak; record the size in the repo |
| Bill spike | autoscaling to max, egress | cap max instances, check for a retry storm or a bot |
| Platform retirement (App Runner) | provider notice | move the same image to the provider's suggested service (ECS Express Mode for App Runner) with DNS weights |

## Cost levers
- **PaaS**: right-size instances from real memory use; one service with several processes before many tiny
  services; scale to zero for staging and previews; watch bandwidth and log add-ons.
- **Serverless containers**: request-based billing for spiky traffic, instance-based for steady traffic
  (Cloud Run instance-based CPU is cheaper per second); cap max instances; ARM where offered (Fargate ARM about
  20% cheaper per vCPU-hour than x86 at list price).
- **VM**: a VPS is the cheapest compute per GB of RAM; the hidden cost is the hours to patch, back up and fix
  it.
- **Kubernetes**: the cluster fee is small; nodes sized for peak, idle requests and per-cluster add-ons are
  the bill ([RUN-K8S](RUN-K8S.md)).

## Sources
- [Task definition parameters](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html) · AWS · `stopTimeout` default 30 s, max 120 s on Fargate (read 2026-12-05)
- [Render pricing](https://render.com/pricing) · Render · instance and workspace prices, log retention, domains and bandwidth per plan (read 2026-12-05)
- [Render logging](https://render.com/docs/logging) · Render · retention set by plan, log streams for longer (read 2026-12-05)
- [Render environment variables](https://render.com/docs/environment-variables) · Render · `RENDER_GIT_COMMIT` at build and run time (read 2026-12-05)
- [Render TLS](https://render.com/docs/tls) · Render · managed certificates, automatic HTTP-to-HTTPS redirect (read 2026-12-05)
- [FastAPI Cloud pricing](https://fastapicloud.com/pricing) · FastAPI Cloud · Hobby and Pro plans, compute prices, contact for regions and DPA (read 2026-12-05)
- [FastAPI Cloud privacy policy](https://fastapicloud.com/legal/privacy-policy) · FastAPI Cloud · hosted and operated in the United States (read 2026-12-05)
- [Render free instances](https://render.com/docs/free) · Render · spin-down after 15 minutes, 750 hours, Postgres expiry (read 2026-12-04)
- [Fly.io pricing](https://docs.fly.io/about/pricing) · Fly.io · Machine and volume prices (read 2026-12-04)
- [Railway pricing](https://railway.com/pricing) · Railway · plans, per-resource prices, free sleep (read 2026-12-04)
- [Heroku pricing](https://www.heroku.com/pricing) · Heroku · dyno prices (read 2026-12-04)
- [An update on Heroku](https://heroku.com/blog/an-update-on-heroku) · Heroku · February 2026 status, Enterprise contracts limited, self-serve continues (read 2026-12-04)
- [Cloud Run pricing](https://cloud.google.com/run/pricing) · Google Cloud · free tier, per-second rates, idle min-instance rates (read 2026-12-04)
- [Cloud Run concurrency](https://docs.cloud.google.com/run/docs/about-concurrency) · Google Cloud · default 80, max 1,000 (read 2026-12-04)
- [Azure Container Apps pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/) · Microsoft · free grant (read 2026-12-04)
- [Azure Container Apps overview](https://learn.microsoft.com/en-us/azure/container-apps/overview) · Microsoft · features, scale to zero limits (read 2026-12-04)
- [AWS App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) · AWS · closed to new customers, ECS Express Mode migration (read 2026-12-04)
- [Amazon ECS Express Mode](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html) · AWS · what it provisions, pricing (read 2026-12-04)
- [AWS Fargate pricing](https://aws.amazon.com/fargate/pricing/) · AWS · vCPU-hour and GB-hour rates (read 2026-12-04)
- [AWS Price List, Amazon ECS us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECS/current/us-east-1/index.json) · AWS · Fargate per vCPU-hour and GB-hour; eu-central-1 from the same path (read 2026-12-05)
- [AWS Price List, Elastic Load Balancing us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/us-east-1/index.json) · AWS · ALB-hour and LCU-hour (read 2026-12-05)
- [AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/) · AWS · request and GB-second prices, free tier (read 2026-12-04)
- [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) · AWS · 30-minute timeout, payload limits, Web Functions limits (read 2026-12-04)
- [Hetzner Cloud](https://www.hetzner.com/cloud) · Hetzner · starting prices €5.49 and €5.99, cost-optimized plans unavailable (read 2026-12-04)
- [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets) · DigitalOcean · Basic Droplet from $4 (read 2026-12-04)
- [Procfile](https://devcenter.heroku.com/articles/procfile) · Heroku · process types, only `web` gets HTTP, scaled separately (read 2026-12-04)
- [Background workers](https://render.com/docs/background-workers) · Render · a separate service with no inbound traffic (read 2026-12-04)
- [Vercel environments](https://vercel.com/docs/deployments/environments) · Vercel · preview deployment per branch and pull request (read 2026-12-04)
- [Netlify Deploy Previews](https://docs.netlify.com/deploy/deploy-types/deploy-previews/) · Netlify · a preview per pull request (read 2026-12-04)
- [Cloudflare Pages](https://developers.cloudflare.com/pages/) · Cloudflare · static and full-stack sites; start new projects on Workers (read 2026-12-04)
- [Restrict access to an Amazon S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) · AWS · origin access control keeps the bucket private (read 2026-12-04)
- [Task lifecycle](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-lifecycle-explanation.html) · AWS · deregistration from the load balancer before SIGTERM (read 2026-12-05)
- [Target group attributes](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html) · AWS · deregistration delay, 300 s default (read 2026-12-05)
- [Kamal](https://kamal-deploy.org/) · 37signals · container deploys to plain Linux servers (read 2026-12-04)
- [EKS pricing](https://aws.amazon.com/eks/pricing/) · AWS · $0.10 per cluster-hour standard support (read 2026-12-04)
- [GKE pricing](https://cloud.google.com/kubernetes-engine/pricing) · Google Cloud · $0.10 per cluster-hour, $74.40 monthly credit (read 2026-12-05)
- [Simplicity, Site Reliability Engineering](https://sre.google/sre-book/simplicity/) · Google SRE book · prefer boring systems, cut accidental complexity (read 2026-12-04)
