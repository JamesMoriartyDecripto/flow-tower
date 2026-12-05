# CD-ARTIFACT · What exactly do we deploy, and how do we prove which build it is?

- **Area**: delivery
- **Owner**: release
- **Related checks**: DOP02, DOP11, DOP14, DOP17, DOP39
- **Last checked**: 2026-12-04

## Short answer
Deploy something with an identity you can name in one line: a git tag at minimum, an immutable image digest
or a versioned package once you build in CI. Build it once, then promote the same bytes through staging to
production with configuration from the environment (DORA: "Use the same packages for every environment").
The running service reports its revision. SBOM and provenance cost little once you have an image built in
CI; signing with verification at deploy time is worth it when customers or a regulator ask for supply-chain
evidence, or when several teams push to the same registry. What changes the answer: `regulated` and `data`
(tier 3 wants provenance and verification), and whether the platform already builds images for you (PaaS).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Git checkout on the host at a tag, `npm ci` on the host, process supervisor | one VM, tier 0 only, skills: Linux | 0 | one developer | hours |
| 2 | Package or bundle built in CI (tarball, wheel, jar, static `dist/`), stored as a release asset, deployed by version | no containers, but builds must not depend on the host | 0 (release assets, package registry within plan storage) | the same | a day |
| 3 | Container image built in CI, pushed to a registry, deployed by digest; tag = version + commit | containers in staging and production, or any PaaS or Kubernetes | registry storage: GHCR, GitLab registry, cloud registries (to verify per provider) | Docker skills | a day or two |
| 4 | Step 3 + SBOM (Syft, CycloneDX or SPDX) and build provenance (GitHub artifact attestations, SLSA Build L2) | customers ask what is inside, or you must answer "are we affected?" in minutes | 0 on hosted CI | the same | hours |
| 5 | Step 4 + signature verified before deploy (Cosign keyless, `gh attestation verify`, Kubernetes admission policy: Kyverno, Sigstore policy-controller); SLSA Build L3 via isolated reusable workflows | tier 3, several teams or vendors pushing images, or a contract term | policy controller to run | a platform or security engineer | days to weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| On a PaaS ([RUN-WHERE](RUN-WHERE.md) step 1-2) | the PaaS build (buildpack) while production is the only environment; an image built once in CI (3) when staging and production must run the same build, or to leave the platform | the platform records the build; an image lets you promote the same bytes and leave the platform |
| Tier 0 · prototype | 1 if [RUN-WHERE](RUN-WHERE.md) chose a VM, or the PaaS's own build | Nothing to promote yet; tag what you deploy |
| Tier 1 · first customers | on a PaaS, its own build until a second environment needs the same bytes, then 3 (image); 3 on containers; if [RUN-WHERE](RUN-WHERE.md) chose a systemd VM, a CI-built tarball (2); revision reporting either way | Build once in CI, not on the host; roll back to a named version |
| Tier 2 · growth | 3, with 4 once images exist | Same bytes in staging and production; answer CVE questions fast |
| Tier 3 · enterprise or regulated | 4, then 5 when customers or auditors ask | Traceability from source to running artifact (SLSA, EU DORA ICT change management, SOC 2 change evidence) |
| Selling software or devices into the EU | 4 at least | The Cyber Resilience Act applies to products with digital elements: reporting from 2026-09-11, fully from 2027-12-11 (applicability to a pure SaaS: to verify with counsel) |
| Library or CLI published to a registry | 2 + provenance (npm `--provenance`, PyPI trusted publishing) | Consumers verify where it came from |

## Move up when
- **"It works on staging" but production differs**, or a host build failed on a missing tool → step 2 or 3.
- **More than one host or environment** runs the service → build once in CI (step 2 or 3), promote by version.
- **A customer security questionnaire asks for an SBOM or provenance**, or a CVE takes more than a day to
  triage across services → step 4.
- **More than one team or an outside vendor can push to the registry**, or the cluster runs images from
  several sources → step 5: verify signatures at admission.

## Do not adopt when
- **Signing without verifying**: a signature nobody checks proves nothing. Add verification at deploy or
  admission in the same change, or skip signing.
- **SLSA Build L3 for a tier 1 service**: L2 (hosted build, signed provenance) covers tampering after the
  build; L3 targets tampering during the build by insiders and other tenants. Wait for a threat model that
  names them.
- **Images for a single-VM app with no container skills** just to have an artifact: a tagged checkout or a CI
  tarball is identifiable too (DOP14 accepts `commit`).
- **Rebuilding per environment** (`docker build` in the deploy job for staging and again for production):
  you test one artifact and ship another.
- **Signing every test build**: GitHub's guidance is to sign releases people run, not every build.

## Minimum good setup
Versioning: SemVer 2.0.0 for libraries and public APIs; for a deployed service a sortable tag per deploy is
enough (`v2026.12.04-1` or `v1.14.2`), and the image tag carries the commit (`1.14.2-3f2a9c1`). Never deploy
`latest`; deploy the digest (`ghcr.io/org/api@sha256:...`): tags are mutable, digests are not.

Revision reporting (DOP14): inject the commit at build (`--build-arg GIT_SHA=$GITHUB_SHA`, or `git rev-parse
HEAD` in the deploy script) and return it from the health route (`/healthz`, or `/readyz` where liveness and readiness are apart) and
the first log line.

Build, attest and promote on GitHub Actions:

```yaml
jobs:
  image:
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write, id-token: write, attestations: write }
    outputs: { digest: ${{ steps.push.outputs.digest }} }
    steps:
      - uses: actions/checkout@<sha> # vX.Y.Z
      - uses: docker/login-action@<sha> # vX.Y.Z
        with: { registry: ghcr.io, username: ${{ github.actor }}, password: ${{ secrets.GITHUB_TOKEN }} }
      - id: push
        uses: docker/build-push-action@<sha> # vX.Y.Z
        with: { push: true, tags: "ghcr.io/${{ github.repository }}:${{ github.sha }}" }
      - uses: actions/attest@<sha> # v4.x: SLSA provenance signed with Sigstore
        with:
          subject-name: ghcr.io/${{ github.repository }}
          subject-digest: ${{ steps.push.outputs.digest }}
          push-to-registry: true
      - run: syft "ghcr.io/${{ github.repository }}@${{ steps.push.outputs.digest }}" -o cyclonedx-json=sbom.cdx.json
      # attach it: actions/attest with sbom-path: sbom.cdx.json
```

Deploy jobs (staging, then production) take `needs.image.outputs.digest`; they never build. Before deploy:
`gh attestation verify oci://ghcr.io/org/api@sha256:... -R org/api`. With Cosign keyless instead:
`cosign verify <image>@<digest> --certificate-identity=<workflow identity> --certificate-oidc-issuer=<issuer>`
(the identity is the workflow path and ref; verify both, not only the issuer).

Private repositories use GitHub's own Sigstore instance (no public transparency log). Attestations on a
private repo need GitHub Enterprise Cloud; on Free, Pro and Team they work on public repos only. Below
Enterprise, sign the image with Cosign keyless from the workflow instead.

Dangerous defaults: `docker build` with secrets in `ARG` (they stay in image history; use `--secret`);
base images by mutable tag (pin by digest or exact tag, DOP11); registries that allow overwriting a tag
(turn on tag immutability where the registry offers it).

## Automate
- Step 1-2: the deploy script tags; CI attaches the build to the tag.
- Step 3-4: image build, SBOM, provenance in the same job; Dependabot/Renovate for base images.
- Step 5: verification in the deploy job or an admission controller; registry retention rules (keep the
  last N releases and anything deployed).
- Leave manual on purpose: promotion to production (a go, see [CD-RELEASE](CD-RELEASE.md)); exceptions to admission policy.

## Where to look
- **In the repo**: `Dockerfile*`, `.dockerignore`, `docker-bake.hcl`, `compose*.yaml`; workflow steps
  `docker/build-push-action`, `actions/attest*`, `anchore/sbom-action`, `syft`, `cosign`,
  `slsa-framework/slsa-github-generator`; `package.json` `"version"`, `npm publish --provenance`,
  `pyproject.toml` version; `.goreleaser.yaml`; `release-please-config.json`, `.releaserc*`
  (semantic-release), `CHANGELOG.md`; deploy scripts that `git tag` or `git checkout <tag>`; health routes
  that return a `revision`, `version`, `commit` field; `kyverno` or `ClusterImagePolicy` manifests.
- **Outside the repo** (read-only): `git tag --sort=-creatordate`, `gh release list`,
  `docker buildx imagetools inspect <image>:<tag>` (digest), `gh attestation verify ...`,
  `cosign tree <image>`, `crane digest <image>`, the health route on staging and production (same revision?).

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Staging and production run different builds | Health routes report different revisions for "the same release" | Redeploy production from the promoted digest; remove the build from the deploy job |
| Tag moved | Rollback to `v1.4` brings different code | Deploy by digest; protect tags (rulesets, GitLab protected tags) |
| Verification fails at deploy | Deploy stops with an identity mismatch | Do not bypass; check the workflow identity and ref, rebuild from the tag |
| CVE in a dependency | Advisory | Search the SBOMs (`grype sbom:...` or the registry's scanner) for affected services, patch, rebuild, promote |
| Registry outage or deleted image | Pods in `ImagePullBackOff` | Keep the running replicas; restore from retention, or rebuild the tag reproducibly |

## Cost levers
- Registry storage grows with every build: retention rules (keep released and deployed, expire PR images).
- Multi-stage builds and slim bases cut storage, transfer and pull time.
- Build cache (`cache-from: type=gha`) cuts CI minutes; it counts toward the 10 GB Actions cache.
- Attestations and SBOMs on hosted CI cost seconds; the real cost of step 5 is running and maintaining policy.

## Sources
- [Using artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) · GitHub · private and internal repos need Enterprise Cloud (read 2026-12-05)
- [Deployment automation](https://dora.dev/capabilities/deployment-automation/) · DORA · same packages for every environment, configuration separate (read 2026-12-04)
- [Build, release, run](https://12factor.net/build-release-run) · The Twelve-Factor App · immutable releases with unique ids (read 2026-12-04)
- [SLSA security levels v1.1](https://slsa.dev/spec/v1.1/levels) · SLSA (OpenSSF) · Build L0-L3 and the threats each covers (read 2026-12-04)
- [Build track basics v1.2](https://slsa.dev/spec/v1.2/build-track-basics) · SLSA (OpenSSF) · v1.2 is current (read 2026-12-04)
- [Source track requirements v1.2](https://slsa.dev/spec/v1.2/source-requirements) · SLSA · Source L1-L4, L4 two-party review (read 2026-12-04)
- [Artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations) · GitHub · Build L2 alone, L3 with reusable workflows, private-repo Sigstore instance, what to sign (read 2026-12-04)
- [Use artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) · GitHub · `actions/attest`, permissions, `gh attestation verify` (read 2026-12-04)
- [Cosign signing overview](https://docs.sigstore.dev/cosign/signing/overview/) · Sigstore · keyless signing with Fulcio and Rekor (read 2026-12-04)
- [Cosign verifying](https://docs.sigstore.dev/cosign/verifying/verify/) · Sigstore · identity and issuer flags (read 2026-12-04)
- [Syft](https://github.com/anchore/syft) · Anchore · SBOM generation in CycloneDX and SPDX (read 2026-12-04)
- [SBOM](https://www.cisa.gov/sbom) · CISA · SBOM role, 2025-2026 minimum elements updates (read 2026-12-04)
- [Image digests](https://docs.docker.com/dhi/core-concepts/digests/) · Docker · tags mutable, digests immutable, pin by digest (read 2026-12-04)
- [Semantic Versioning 2.0.0](https://semver.org/) · semver.org (read 2026-12-04)
- [Cyber Resilience Act summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary) · European Commission · dates, remote data processing in scope (read 2026-12-04)
