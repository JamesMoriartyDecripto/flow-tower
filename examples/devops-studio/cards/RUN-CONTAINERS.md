# RUN-CONTAINERS · Should we containerize, and what makes a good image?

- **Area**: runtime
- **Owner**: runtime
- **Related checks**: DOP11, DOP13, DOP14, DOP35, DOP38, DOP39
- **Last checked**: 2026-12-04

## Short answer
Containerize once the app has real users or more than one place it runs: the image becomes the one artifact
that CI tests, staging runs and production runs, and it moves between a PaaS, a VM and a cluster unchanged.
A good image is **multi-stage**, built on a **pinned, minimal base** (exact tag plus digest), runs as a
**non-root user**, starts the app in **exec form** so it receives SIGTERM, carries no secrets, and is
**linted (hadolint) and scanned** in CI. On one host, run it with **Docker Compose** (restart policy, log
rotation, health check). Skip containers for a solo prototype on a PaaS buildpack, or for a single-runtime app
already well run by systemd ([RUN-PROCESS](RUN-PROCESS.md)).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 0 | **No container**: PaaS buildpack or systemd on a VM | prototype, one runtime, one host | 0 | none extra | none |
| 1 | **Dockerfile** built in CI, pushed to a registry (GHCR, GitLab, ECR, Artifact Registry, ACR, Docker Hub), run by a PaaS | first customers, want portability | registry often free at small size (to verify per plan) | any developer, an afternoon of Docker | hours |
| 2 | **Compose on one host** (app, proxy, worker; DB preferably managed) | one VM, several processes | the VM | Docker + Linux | a day |
| 3 | **Hardened image pipeline**: digest pinning with Renovate/Dependabot, scanning gate, SBOM, signature (Cosign) | tier 2-3, customers ask for SBOMs | CI minutes | one person owning the pipeline | days |
| 4 | **Orchestrated**: Kamal across hosts, ECS/Fargate, Cloud Run, Container Apps, or Kubernetes | several hosts or services | see [RUN-WHERE](RUN-WHERE.md), [RUN-K8S](RUN-K8S.md) | | weeks |

Base image choices, from biggest to smallest: Debian/Ubuntu (`-slim` variants), Alpine (musl libc: check
native modules), distroless (`gcr.io/distroless/nodejs24-debian13:nonroot`, no shell or package manager;
`:debug` tags add a busybox shell), Docker Hardened Images (free under Apache 2.0 since December 2025;
paid Enterprise tier for patch SLAs and FIPS), Chainguard images. Prefer the runtime's official image or a
hardened one; never an unknown user's image.

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 0 or 1 | a PaaS builds from the repo; add a Dockerfile when you want to leave |
| Tier 1 · first customers | 1 (+2 if [RUN-WHERE](RUN-WHERE.md) chose a VM) | one artifact, roll back by tag; hadolint and a scan in CI |
| Tier 2 · growth | 3 + 4 | reproducible, scanned, identified images (DOP14) |
| Tier 3 · enterprise or regulated | 3 with a gate, signed images, SBOM per release, private registry | NIST SP 800-190 risk areas: image, registry, orchestrator, host |
| `data: sensitive` | 3 | known contents, no secrets in layers, minimal base |
| Team without Docker skills and on a PaaS | 0 | the buildpack is maintained by the platform |

## Move up when
- **Two environments behave differently** with the same code, or the runtime on hosts drifts from CI
  (DOP39): step 1.
- **More than one process on a VM** (web, worker, proxy): step 2.
- **A customer or auditor asks for an SBOM or provenance**, or critical CVEs sit unpatched in images for weeks:
  step 3.
- **More than one host must run the same containers**: step 4.

## Do not adopt when
- **Compose across several hosts**: Compose targets one host (Docker documents Swarm for multi-host). Use
  Kamal, a managed container service, or Kubernetes.
- **A database in a container on the app VM for real data**, without backups and tested restore: use a
  managed database, or follow [DATA-BACKUPS](DATA-BACKUPS.md) first.
- **Images built on a laptop and pushed by hand** to production: build in CI only.
- **`latest` tags** in production manifests: you cannot tell what runs or roll back.

## Minimum good setup
Node.js example (adapt the stages for other runtimes). Pin the base by tag and digest; let Renovate or
Dependabot (`package-ecosystem: docker`) update the digest.

```dockerfile
# syntax=docker/dockerfile:1
# illustrative tag; take the digest from the registry. Dockerfiles have no end-of-line comments.
ARG NODE_IMAGE=node:24.11-bookworm-slim@sha256:<digest>

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps  --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3000
# no curl in slim images: probe with the runtime itself; /healthz is the single combined probe
# (/livez and /readyz stay for orchestrators that probe them apart)
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
STOPSIGNAL SIGTERM
CMD ["node", "dist/server.js"]
```

Rules behind it:
- **Exec form** (`CMD ["node", ...]`): shell form runs under `/bin/sh -c`, which does not forward signals, so
  `docker stop` cannot stop the app gracefully. Wrapper scripts end with `exec "$@"`. If the app spawns
  children, run with `--init` (tini) or `init: true` in Compose.
- **`.dockerignore`** excludes `.git`, `node_modules`, `.env*`, test data and local builds. Secrets never go in
  `ARG`/`ENV` or a layer; use `RUN --mount=type=secret` at build time and the platform's secrets at run time.
- **Non-root**: `USER` with a fixed UID in the final stage; hadolint DL3002 flags only an explicit last `USER root`
  (or `0`), not a missing `USER`, so check for the `USER` line itself.
- **Size**: only runtime files in the final stage; combine `apt-get update` and `install` in one `RUN` and
  remove `/var/lib/apt/lists`.
- **Healthcheck defaults** are 30 s interval, 30 s timeout, 3 retries: set a short timeout. Kubernetes ignores
  `HEALTHCHECK`; it uses probes ([RUN-K8S](RUN-K8S.md)).
- **Tags**: push `:<git-sha>` (and a release tag); deploy by digest. Pull rate limits on Docker Hub: 100 pulls
  per 6 hours per IP unauthenticated, 200 authenticated (Personal); mirror bases into your registry for CI at
  scale.

Compose on one host (`compose.yaml` plus `compose.production.yaml` override):
```yaml
services:
  api:
    image: ghcr.io/ORG/api@sha256:<digest>
    restart: unless-stopped             # Docker doubles the delay between restarts, so a crash loop backs off
    init: true
    read_only: true
    tmpfs: [/tmp]                       # ECS on Fargate has no tmpfs: use a bind-mount task volume
    env_file: /etc/app/api.env          # outside the repo, mode 0600
    ports: ["127.0.0.1:3000:3000"]      # only the proxy is public
    stop_grace_period: 30s
    mem_limit: 1g                        # illustrative
    security_opt: ["no-new-privileges:true"]
    cap_drop: [ALL]
    logging:
      driver: json-file
      options: { max-size: "10m", max-file: "3" }
  proxy:
    image: caddy:2@sha256:<digest>
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro", "caddy_data:/data"]
volumes: { caddy_data: {} }
```
Dangerous defaults named: the `json-file` log driver does not rotate (`max-size` unlimited) and fills the
disk; restart policy defaults to `no`; ports published as `"3000:3000"` bind on all interfaces and Docker's
NAT rules bypass a host firewall such as ufw; the default user is root.

Deploy one service: `docker compose pull api && docker compose up -d --no-deps api`. This restarts the
container (brief downtime); for zero downtime on one host use Kamal or two replicas behind the proxy.

## Automate
- **CI on every pull request**: `hadolint Dockerfile` (fail on `error`, or `warning` from tier 2), build, run
  the tests in the image, scan (`trivy image --severity HIGH,CRITICAL --exit-code 1` or
  `grype IMAGE --fail-on high`), with an ignore file that has an expiry per entry.
- **On merge**: push `:<sha>` with the CI token (GHCR packages start private), generate an SBOM (Syft or
  `docker buildx --sbom=true`), sign or attest (Cosign, GitHub attestations) for tier 2+ (DOP14).
- **Weekly**: rebuild with `--pull` so base fixes land even without code changes; Renovate/Dependabot bumps
  digests.
- **Pin scanner actions and binaries too**: in March 2026 `aquasecurity/trivy-action` and `setup-trivy` tags
  were force-pushed to malicious commits and Trivy v0.69.4-0.69.6 artifacts were malicious; SHA-pinned and
  digest-pinned users were not affected.
- Leave manual: accepting a CVE (a dated decision in the ignore file), deleting old images.

## Where to look
- **In the repo**: `Dockerfile`, `*.Dockerfile`, `Dockerfile.*`, `Containerfile`, `.dockerignore`,
  `compose.yaml`, `compose.*.yaml`, `docker-compose*.yml`, `.hadolint.yaml`, `.trivyignore`,
  `.grype.yaml`, `renovate.json` / `.github/dependabot.yml` with `docker`, `docker-bake.hcl`,
  `config/deploy.yml` (Kamal), `skaffold.yaml`, `devcontainer.json` (dev only, not runtime). Flags: one
  `FROM`, `FROM x:latest` or no tag, no `USER` or `USER root`, `ADD http`, `ENV *_KEY=`/`*_SECRET=`, shell-form
  `CMD`, `ports: "N:N"` without `127.0.0.1`, no `logging` options.
- **Outside the repo** (read-only): `docker inspect --format '{{.Config.User}} {{.HostConfig.RestartPolicy}}'
  CONTAINER`, `docker image inspect IMAGE`, `docker compose ps`, `docker system df`,
  `docker buildx imagetools inspect IMAGE`, `trivy image IMAGE`, `grype IMAGE`, `crane digest IMAGE`,
  `gh api /orgs/ORG/packages?package_type=container`, `cosign verify`.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Disk full on the host | containers fail to write, `docker system df` large | set log rotation, `docker image prune` of unused images (check first), move to `local` or journald driver |
| App not stopping gracefully | 10 s pause then kill on `docker stop` (Docker's default), cut requests | exec-form CMD, handle SIGTERM, set `stop_grace_period` |
| Crash loop | `docker ps` shows `Restarting`; restart delay doubles from 100 ms to 1 minute | `docker logs --tail 200`, roll back to the previous digest |
| Unhealthy | `docker ps` shows `(unhealthy)`; Docker itself does not restart it | Compose/Docker do not act on health alone: alert on it, or use an orchestrator |
| New critical CVE in base | scanner or advisory | rebuild with `--pull`, redeploy; if no fix, document and mitigate |
| Registry pull limit or outage | `toomanyrequests`, image pull errors | authenticate pulls, mirror bases to your registry |

## Cost levers
- Smaller images pull faster and cut registry storage and egress; distroless or slim bases plus multi-stage.
- Registry retention: keep the last N tags plus every released one; delete untagged layers (manual first).
- Build cache (`--mount=type=cache`, CI cache backends) cuts CI minutes.
- ARM images (`linux/arm64`) run on cheaper instances where the platform offers them (see Fargate ARM in
  [RUN-WHERE](RUN-WHERE.md)); build multi-arch with buildx.

## Sources
- [Fargate task definition differences](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html) · AWS · `tmpfs` not supported on Fargate, bind mounts for ephemeral storage (read 2026-12-05)
- [Docker build best practices](https://docs.docker.com/build/building/best-practices/) · Docker · minimal and trusted bases, digest pinning with Dependabot, multi-stage, USER, `--pull`, `exec "$@"` (read 2026-12-04)
- [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/) · Docker · `COPY --from`, `--target` (read 2026-12-04)
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/) · Docker · HEALTHCHECK defaults, STOPSIGNAL, shell vs exec form and signals (read 2026-12-04)
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) · Docker · `--init`, restart policies and backoff, `--read-only` (read 2026-12-04)
- [JSON file logging driver](https://docs.docker.com/engine/logging/drivers/json-file/) · Docker · no rotation by default, `max-size`/`max-file` (read 2026-12-04)
- [docker container stop](https://docs.docker.com/reference/cli/docker/container/stop/) · Docker · 10 s default before SIGKILL (read 2026-12-04)
- [Packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/) · Docker · published ports bypass ufw (read 2026-12-04)
- [Compose in production](https://docs.docker.com/compose/how-tos/production/) · Docker · override files, restart policy, `up --no-deps`, single host vs Swarm (read 2026-12-04)
- [Docker Hub usage and limits](https://docs.docker.com/docker-hub/usage/) · Docker · pull limits per 6 hours (read 2026-12-04)
- [Free Docker Hardened Images](https://www.docker.com/blog/docker-hardened-images-for-every-developer/) · Docker · Apache 2.0, free catalog, Enterprise tier (read 2026-12-04)
- [distroless](https://github.com/GoogleContainerTools/distroless) · Google · images, `:nonroot`, `:debug` tags (read 2026-12-04)
- [hadolint](https://github.com/hadolint/hadolint) · hadolint · DL3002, DL3006, DL3007, DL3008, failure-threshold (read 2026-12-04)
- [DL3002](https://github.com/hadolint/hadolint/wiki/DL3002) · hadolint · fires only on a last `USER` of root or 0, not on a missing `USER` (read 2026-12-05)
- [Trivy documentation](https://trivy.dev/docs/latest/) · Aqua Security · scan targets and scanners (read 2026-12-04)
- [Trivy supply chain compromise GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23) · Aqua Security · affected tags and versions, pin by SHA/digest (read 2026-12-04)
- [Grype](https://github.com/anchore/grype) · Anchore · image and SBOM vulnerability scanner, Apache-2.0 (read 2026-12-04)
- [Working with the Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) · GitHub · ghcr.io, GITHUB_TOKEN, private by default (read 2026-12-04)
- [NIST SP 800-190 Application Container Security Guide](https://csrc.nist.gov/pubs/sp/800/190/final) · NIST · container risk areas and countermeasures (read 2026-12-04)
- [Kamal](https://kamal-deploy.org/) · 37signals · zero-downtime container deploys to plain servers (read 2026-12-04)
