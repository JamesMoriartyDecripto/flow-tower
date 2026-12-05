# CD-PIPELINE · What runs on every pull request, and what must pass before a merge?

- **Area**: delivery
- **Owner**: cicd
- **Related checks**: DOP01, DOP02, DOP03, DOP04, DOP05, DOP06, DOP07, DOP08, DOP13, DOP15
- **Last checked**: 2026-12-04

## Short answer
One workflow on the code host's own CI (GitHub Actions or GitLab CI) that runs on every pull request:
install from the lockfile, lint, typecheck, unit tests, integration tests against a real database in a
service container, a dependency audit. Under 10 minutes (illustrative target), hosted runners, read-only
token, third-party actions locked to a commit. The default branch requires those checks and one review by
someone other than the author. Change this only when: the plan has no branch protection on private repos
(GitHub Free), the team grows past a few merges an hour (merge queue), or the repo holds several services
(path filters, then affected-only builds).

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 | Local checks only (`npm run check`, pre-commit hook) | solo prototype, no real users | 0 | the author | an hour |
| 2 | One CI workflow on pull requests and pushes to main, hosted runners, dependency cache | any repo with users or a second developer | 0 to ~20 USD: GitHub Free includes 12 USD of compute (about 2,000 Linux minutes); GitLab Free 400 compute minutes | one developer who knows the stack | half a day |
| 3 | Step 2 + required checks and review on the default branch (ruleset or protected branch), CODEOWNERS, least-privilege token, actions locked, OIDC where the deploy target supports it (otherwise a deploy-scoped platform token in the environment's secrets); from tier 2, static analysis (DOP15): CodeQL where the plan offers it (public repos, or private with GitHub Code Security), Semgrep Community Edition otherwise | real customers, more than one committer, any regulated or sensitive data | GitHub Team 4 USD per user (needed for protection on private org repos); GitLab Premium price to verify | the same, plus an admin for settings | a day |
| 4 | Step 3 + merge queue, split jobs in parallel, test sharding, larger runners | main breaks from merged-but-stale PRs, or the wait for checks exceeds about 15 minutes | larger Linux 4-core 0.012 USD/min | someone owns CI health | days |
| 5 | Self-hosted or third-party runners (ephemeral, autoscaled: Actions Runner Controller on Kubernetes, GitLab Runner autoscaler) | hosted minutes cost more than a fleet of own build machines, a GPU, a private network, or data residency is a contract term | compute plus the people to run it; GitHub's announced self-hosted platform fee was postponed (status to verify) | a platform engineer part-time | weeks |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 2 | Free at this volume; catches the broken build before a user does |
| Tier 1 · first customers | 3 | One review and green checks are the cheapest change control there is |
| Tier 2 · growth | 3, add 4 when the signals below show | Parallel work makes stale merges and slow CI the bottleneck |
| Tier 3 · enterprise or regulated | 3 with "no bypass", signed commits optional, audit log kept | Separation of duties and a record of who approved what (EU DORA Art. 9 change management, which binds the financial entity and reaches its ICT providers through Art. 30 contract terms; SOC 2 change control) |
| Solo developer, real users | 3 without the second reviewer | Required checks still apply; a second reviewer is impossible, so a recorded self-review (a checklist comment in the PR before the merge) is the compensating control when the team is one person (DOP06; see [CD-RELEASE](CD-RELEASE.md)) |
| GitHub Free, private repos | 2, plus a written rule | Rulesets and protected branches on private repos need Team or a paid plan; state the gap (DOP06 `unavailable`) |
| Public repo | 3, hosted runners only | Self-hosted runners on public repos can be taken over by any pull request |

## Move up when
- **Second committer or first paying customer** → step 3: required checks plus one review.
- **Main goes red after merges that each passed** more than about once a month → merge queue (GitHub needs the `merge_group` trigger in the workflow; GitLab: merge trains, Premium).
- **PR checks take more than about 15 minutes at p50** for two weeks → cache dependencies, split jobs, shard tests, then larger runners. Measure before buying.
- **Hosted bill above the cost of a small fleet of own build machines plus the hours to run it** (compare at 3 months of real usage) → step 5, ephemeral runners only.
- **More than one deployable in one repo** and builds rebuild everything → path filters (`on.pull_request.paths`, GitLab `rules:changes`), then a build tool that knows the dependency graph (Nx, Turborepo, Bazel, Pants).

## Do not adopt when
- **Self-hosted runners for a public repo**: GitHub says they "should almost never be used for public repositories". Use hosted.
- **Persistent (non-ephemeral) self-hosted runners** for any repo where people outside the core team can open PRs: one job can leave something for the next.
- **`pull_request_target` to get secrets into PR builds**: it runs privileged; never check out the PR head in it. Split with `workflow_run` instead, and treat what the first run produced as data: a `workflow_run` job "is able to access secrets and write tokens, even if the previous workflow was not" (GitHub), so it never checks out, builds or runs the PR's code or its artifacts.
- **A coverage percentage gate**: it rewards trivial tests (DOP09 is `later` and has no gate).
- **A monorepo to share code between two small services** when a package registry would do; and **polyrepo per microservice** for a team of three: the cost is in cross-repo changes and version skew. Default: one repo per deployable that has its own release cycle; a monorepo when changes routinely span services and the team will invest in affected-only builds.
- **Many required checks that are flaky**: a flaky required check trains people to re-run until green. Quarantine the test, fix it, then re-require.

## Minimum good setup
GitHub Actions, Node service with PostgreSQL (adapt the commands; keep the shape):

```yaml
# .github/workflows/ci.yml
name: ci
on:
  pull_request:
  push: { branches: [main] }
  merge_group:            # only if a merge queue is on
permissions:
  contents: read          # default for every job; raise per job only where needed
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    services:
      postgres:
        image: postgres:18          # the major version production runs (DOP39)
        env: { POSTGRES_PASSWORD: postgres }
        options: --health-cmd "pg_isready" --health-interval 10s --health-timeout 5s --health-retries 5
        ports: ["5432:5432"]
    steps:
      - uses: actions/checkout@<40-char-sha> # vX.Y.Z
        with: { persist-credentials: false }
      - uses: actions/setup-node@<40-char-sha> # vX.Y.Z
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci                 # fails if package-lock.json is missing or stale (DOP02)
      - run: npm run lint && npm run typecheck
      - run: npm test
      - run: npm run test:integration
        env: { DATABASE_URL: postgres://postgres:postgres@localhost:5432/postgres }
      - run: npm audit --audit-level=high   # plus Dependabot/Renovate (DOP13)
  osv:                              # osv-scanner is not on npm: Google ships it as a reusable workflow
    uses: google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml@<40-char-sha> # v2.7.1
    permissions: { actions: read, security-events: write, contents: read }
```

`actions.lock` does not cover reusable workflows, so pin the osv-scanner one by full SHA. On push or a
schedule use `osv-scanner-reusable.yml` instead; outside Actions install the release binary or
`go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest`.

Other stacks run the same jobs with their own locked install and test commands: `uv sync --locked` and
`pytest`; `go test ./...`; `bundle exec rspec`; `mix test`; `mvn -B verify` or `./gradlew check`;
`dotnet test`; Yarn Classic `yarn install --frozen-lockfile` (`--pure-lockfile` only skips writing the lockfile
and does not fail on drift).

What GitHub offers on **private** repositories, by plan (public repositories get all of it on every plan):

| Feature | Free (personal or org) | Pro (personal) | Team (org) | Enterprise Cloud |
|---|---|---|---|---|
| Protected branches | no | yes | yes | yes |
| Rulesets | no | yes | yes | yes |
| Code owners (CODEOWNERS) | no | yes | yes | yes |
| Environment required reviewers, wait timers | no | no | no | yes |
| Environment deployment branch rules, environment secrets | no | yes | yes | yes |
| Code scanning (CodeQL) | no | no | with GitHub Code Security, paid | with GitHub Code Security, paid |
| Merge queue | no | no | no | yes |
| Artifact attestations | no | no | no | yes |

Below the plan that enforces it, the control becomes a written rule plus evidence: a recorded go in the PR or
an issue and a check that fails red rather than a gate that blocks. CODEOWNERS helps only from Pro or Team up,
because GitHub Free ignores it on private repositories.

Settings that make it count:
- **Required checks**: ruleset (GitHub Team+ for private org repos) or protected branch on `main`: require the
  `check` job, require 1 approval, dismiss stale approvals, require approval of the most recent push by
  someone else, block force pushes and deletion, "do not allow bypassing" at tier 3. Read it back with
  `gh api repos/{owner}/{repo}/rules/branches/main`.
- **Lock third-party actions**: GitHub documents a workflow dependency lockfile (one per repository,
  `.github/workflows/actions.lock`, generated by the `gh actions-lock` extension; GA since 2026-10-28 on Free,
  Team and Enterprise Cloud) that records every action
  commit including transitive ones and supersedes SHA pinning; it does not cover reusable workflows
  (`jobs.<id>.uses`), so pin those by SHA. Without the lockfile: full 40-character SHA with the version as a
  comment (`pinact run` writes them) and Dependabot `package-ecosystem: github-actions` to bump them.
  Dependabot does not raise vulnerability alerts for SHA-pinned actions.
- **Static analysis** (DOP15, tier 2): CodeQL default setup in the repo settings where it is available
  (public repos; private repos need a GitHub Code Security license), otherwise `semgrep scan` with
  Semgrep Community Edition (LGPL-2.1, single-file analysis, so it misses cross-file flows) in the same job.
- **Token**: `permissions: contents: read` at the top; a job that comments on PRs adds `pull-requests: write`
  only there. Set the org/repo default to read-only.
- **Cloud credentials**: OIDC where the deploy target supports it (`permissions: id-token: write` on the
  deploy job only; trust policy bound to the repo and to `environment:production` in the `sub` claim). No
  cloud access keys in secrets (DOP05). A PaaS without OIDC gets a deploy-scoped platform token stored in
  the production environment's secrets, never a personal or account-wide token.
  Repos created after 2026-07-15 get an immutable `sub` format with owner and repo ids: write trust
  policies from the token you actually receive.
- **GitLab CI**: pin `include:` to a commit SHA or protected tag and components to a version (versionless
  includes are "unsafe" in GitLab's own guidance); keep the `CI_JOB_TOKEN` allowlist to the project; use
  `id_tokens:` with one `aud` per cloud for OIDC; mask, hide and protect variables; protected branches with
  "Allowed to merge: Maintainers" and "Pipelines must succeed".
- **Lint the workflows themselves**: `actionlint` and `zizmor` in the same job catch injection via
  `${{ github.event.* }}` in `run:`, over-broad permissions and unpinned actions.

Dangerous defaults: an old org whose default `GITHUB_TOKEN` is read-write; `cancel-in-progress` on a
deploy workflow (cancels a half-done deploy: use it on CI only); caches that hold credentials (anyone who
can open a PR can read a base-branch cache).

## Automate
- Every step: dependency and action updates (Dependabot or Renovate), grouped weekly to limit noise.
- Step 3: CODEOWNERS for the paths that need a specific reviewer (infra, auth, migrations).
- Step 4: merge queue; automatic flaky-test detection (rerun counts) feeding a quarantine list.
- Leave manual on purpose: changing required checks and rulesets (an admin action, logged), adding a
  self-hosted build machine, granting a workflow write permissions.

## Where to look
- **In the repo**: `.github/workflows/*.yml` (`on:`, `permissions:`, `uses:` refs, `services:`,
  `id-token`, `pull_request_target`, `merge_group`), `.github/workflows/actions.lock`,
  `.github/dependabot.yml`, `renovate.json`, `.github/CODEOWNERS`, `.gitlab-ci.yml` (`include:`, `rules:`,
  `id_tokens:`, `services:`), `.pre-commit-config.yaml`, lockfiles next to every manifest, `nx.json`,
  `turbo.json`, `pnpm-workspace.yaml`, `WORKSPACE`/`MODULE.bazel` (monorepo); other CI systems:
  `.circleci/config.yml`, `.travis.yml`, `Jenkinsfile`, `bitbucket-pipelines.yml`, `azure-pipelines.yml`,
  `.buildkite/`. A job gated on `if: github.repository == '<upstream>'` runs nothing in a fork or a copy.
- **Outside the repo** (read-only): `gh api repos/{o}/{r}/rulesets`, `gh api repos/{o}/{r}/branches/main/protection`,
  `gh api repos/{o}/{r}/actions/permissions/workflow` (default token permission),
  `gh run list --limit 50 --json conclusion,createdAt,updatedAt` (duration and failure rate),
  `gh api /repos/{o}/{r}/actions/cache/usage`; GitLab: `glab ci list`, project Settings > Repository >
  Protected branches, `GET /projects/:id/protected_branches`. OpenSSF Scorecard (`scorecard --repo=...`)
  gives Branch-Protection, Pinned-Dependencies and Token-Permissions in one run.

## Operate it
| Failure | How it shows | First response |
|---|---|---|
| Flaky test | Re-runs turn red to green with no change | Quarantine (skip with an issue link), fix within the week |
| Cache poisoning or stale cache | Builds pass in CI, fail locally or vice versa | Change the cache key (include the lockfile hash); delete caches with `gh cache delete --all` |
| Compromised action or dependency | Advisory, unexpected network calls in logs | Lockfile/SHA means you are on a known commit: check whether it is the bad one, rotate any secret the job could read |
| Outage of hosted runners | Jobs queued, githubstatus.com incident | Wait; for an urgent fix use the documented manual deploy ([CD-RELEASE](CD-RELEASE.md) runbook) |
| Minutes exhausted | Jobs fail to start with a billing message | Raise the budget or cut: path filters, cancel superseded runs |

## Cost levers
- Hosted minutes: cancel superseded runs (`concurrency`), path filters, cache dependencies, ARM Linux
  (0.005 vs 0.006 USD/min for 2-core), avoid macOS (0.062 USD/min) and Windows (0.010) unless you ship there.
- Public repos: standard hosted runners are free on GitHub.
- Team plan seats cost more than minutes for small teams; it is the price of branch protection on private repos.
- Self-hosted only pays back with sustained usage and an owner; count the person-hours, not only the VM.

## Sources
- [DORA, Reg. (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EUR-Lex · Art. 9 binds financial entities; Art. 28(1)(a) and Art. 30(2) carry the duties to ICT providers by contract; read on an unofficial reproduction (digital-operational-resilience-act.com) because EUR-Lex refused automated access (read 2026-12-05)
- [Managing a merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) · GitHub · private repos need organizations on GitHub Enterprise Cloud; `merge_group` trigger (read 2026-12-05)
- [Using artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) · GitHub · Free, Pro and Team: public repos only; private repos need Enterprise Cloud (read 2026-12-05)
- [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) · GitHub · `workflow_run` has secrets and a write token whatever triggered it (read 2026-12-05)
- [Preventing pwn requests](https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/) · GitHub Security Lab · artifacts from untrusted PRs are untrusted in `workflow_run` (read 2026-12-05)
- [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use) · GitHub · pinning, lockfile, token permissions, `pull_request_target`, self-hosted runners on public repos, OIDC (read 2026-12-04)
- [Workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles) · GitHub · `actions.lock`, one per repository, `gh actions-lock`, no reusable workflows (read 2026-12-05)
- [Workflow lockfiles are generally available](https://blog.github.com/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available/) · GitHub changelog · GA on 2026-10-28 for Free, Team and Enterprise Cloud (read 2026-12-05)
- [Code owners availability](https://github.com/github/docs/blob/main/data/reusables/gated-features/code-owners.md) · GitHub docs source · code owners on private repos from Pro and Team; rulesets, protected branches, environments, merge queue gates in the sibling gated-features files (read 2026-12-05)
- [OSV-Scanner installation](https://google.github.io/osv-scanner/installation/) · Google · release binaries, `go install`, Homebrew; not on npm (read 2026-12-05)
- [OSV-Scanner GitHub Action](https://google.github.io/osv-scanner/github-action/) · Google · reusable workflows `osv-scanner-reusable-pr.yml` and `osv-scanner-reusable.yml`, required permissions (read 2026-12-05)
- [OpenID Connect](https://docs.github.com/en/actions/concepts/security/openid-connect) · GitHub · short-lived cloud tokens, `sub` claim, immutable subject after 2026-07-15 (read 2026-12-04)
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · GitHub · included compute per plan, cache 10 GB (read 2026-12-04)
- [Pricing of Actions runners](https://docs.github.com/en/billing/reference/actions-runner-pricing) · GitHub · per-minute rates (read 2026-12-04)
- [Update to GitHub Actions pricing](https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/) · GitHub changelog · self-hosted platform charge announced, later postponed (read 2026-12-04)
- [GitHub pricing](https://github.com/pricing) · GitHub · Team 4 USD, Enterprise 21 USD per user/month; repository rules on Free for public repos only (read 2026-12-04)
- [GitHub's plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) · GitHub · protected branches, code owners and required reviewers in private repos from Pro (read 2026-12-05)
- [About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) · GitHub · rulesets for Team and Enterprise (read 2026-12-05)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · GitHub · required reviewers and wait timers on private repos only with Enterprise; deployment branches and environment secrets from Pro and Team (read 2026-12-05)
- [About GitHub Advanced Security](https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security) · GitHub · code scanning on private repos needs GitHub Code Security, Team or Enterprise (read 2026-12-05)
- [yarn install](https://classic.yarnpkg.com/en/docs/cli/install) · Yarn · `--frozen-lockfile` fails when an update is needed, `--pure-lockfile` does not (read 2026-12-05)
- [About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · GitHub · available settings (read 2026-12-04)
- [Dependency caching](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching) · GitHub · 10 GB, 7-day eviction, branch scope, no secrets in caches (read 2026-12-04)
- [PostgreSQL service containers](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers) · GitHub (read 2026-12-04)
- [Pipeline security](https://docs.gitlab.com/ci/pipeline_security/) · GitLab · pinning includes and components, protected variables (read 2026-12-04)
- [CI/CD job token](https://docs.gitlab.com/ci/jobs/ci_job_token/) · GitLab · allowlist, fine-grained permissions (read 2026-12-04)
- [OpenID Connect ID tokens](https://docs.gitlab.com/ci/secrets/id_token_authentication/) · GitLab · `id_tokens`, `aud`, `sub` format (read 2026-12-04)
- [Compute minutes](https://docs.gitlab.com/ci/pipelines/compute_minutes/) · GitLab · Free 400 minutes, cost factors (read 2026-12-04)
- [About code scanning](https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning) · GitHub · private repos need a GitHub Code Security license (read 2026-12-04)
- [Semgrep](https://github.com/semgrep/semgrep) · Semgrep · Community Edition, LGPL-2.1, single-function or single-file analysis (read 2026-12-04)
- [Trunk-based development](https://dora.dev/capabilities/trunk-based-development/) · DORA · three or fewer active branches, merge daily (read 2026-12-04)
