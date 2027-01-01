# Flow Tower: notes for Claude

3D tower visualizer for agentic systems. GitHub issues are the source of truth for remaining work; [NEXT.md](NEXT.md) is the current handoff.

## Load on demand (do not read everything up front)

| Task | Read |
|---|---|
| Change code | [docs/architecture.md](docs/architecture.md): data flow, core, documents and reports; then the part you touch: [server and hub](docs/architecture-server.md), [CLI](docs/architecture-cli.md), [app, scene, HUD](docs/architecture-app.md); then only those files |
| Change the YAML schema | [docs/schema.md](docs/schema.md) + `src/core/schema.ts` |
| Write or fix a tower | [docs/what-goes-where.md](docs/what-goes-where.md) (layers, nodes, edges, nested towers); [examples/README.md](examples/README.md): copy the closest example; [docs/generate-a-tower.md](docs/generate-a-tower.md) for codebases |
| Live events / integrations | [docs/realtime.md](docs/realtime.md), `src/core/adapters.ts`, `integrations/` |
| Trace and Analysis (recorded jobs, time bar, `.tower` timeline files) | [docs/trace.md](docs/trace.md), `src/app/trace/`, `src/core/trace*.ts`, `src/server/traces.ts` |
| Record how a tower ran (`flow-tower record`, any system) | [skills/flow-tower-trace](skills/flow-tower-trace/SKILL.md), [docs/trace.md](docs/trace.md), `src/cli/record.ts`, `src/core/session-job.ts`, `src/core/*-log.ts` |
| Voice (commands, agent, spoken replies); where personal data, keys, tokens live (user folder) | [docs/voice.md](docs/voice.md), `src/app/voice/` (parser, mic, agent, tools), `src/server/voice.ts`, the `voice-commands` example tower |
| Your own towers (copy, starter, from scratch, validate, simulate, your library) | [docs/getting-started.md](docs/getting-started.md), [skills/flow-tower-my-library](skills/flow-tower-my-library/SKILL.md) |
| Use an example / contribute a tower (start from an example; add your tower to the examples gallery) | [skills/flow-tower-use-example](skills/flow-tower-use-example/SKILL.md), [skills/flow-tower-contribute](skills/flow-tower-contribute/SKILL.md) |
| Team hub, command center, Hub panel (H), config, satellite, connect a device, share/unshare a tower | [docs/command-center.md](docs/command-center.md) (setup, config precedence), [docs/hub-reference.md](docs/hub-reference.md) (security model, recipes), [docs/hub-alerts.md](docs/hub-alerts.md) (alerts), [skills/flow-tower-command-center](skills/flow-tower-command-center/SKILL.md), [skills/flow-tower-satellite](skills/flow-tower-satellite/SKILL.md) (guided connect and share), then `src/server/{config,hub,auth,relay,enroll,shared-towers,share-sync}.ts` as needed |
| The command-center kit (deploy files) | [examples/command-center/README.md](examples/command-center/README.md) |
| Release a version | [NEXT.md](NEXT.md) § Releasing, `examples/release-auditor` |
| Reports (`flow-tower report`, types, print engine, checks) | [docs/reports.md](docs/reports.md), `src/report/`, [skills/flow-tower-report](skills/flow-tower-report/SKILL.md), [examples/report-studio](examples/report-studio/README.md) |
| Cost and model choice | [skills/flow-tower-costs/SKILL.md](skills/flow-tower-costs/SKILL.md) |
| Improve a tower, best practices, audit rules (AUD01-AUD11), role classes | [docs/best-practices.md](docs/best-practices.md), [skills/flow-tower-optimize](skills/flow-tower-optimize/SKILL.md), `src/core/{audit,roles}.ts`, [examples/tower-optimizer](examples/tower-optimizer/README.md) |
| How the hub works inside | [examples/team-hub](examples/team-hub/README.md): the tower of the hub's own code |
| Model benchmarks | [examples/model-benchmark/README.md](examples/model-benchmark/README.md) |
| The agent skill | [skills/flow-tower/SKILL.md](skills/flow-tower/SKILL.md), [reference.md](skills/flow-tower/reference.md) |
| Prove a change on the real app (launch an isolated instance, drive it, keep evidence) | [.claude/skills/verify-flow-tower](.claude/skills/verify-flow-tower/SKILL.md), its [feature map](.claude/skills/verify-flow-tower/features/README.md) |
| Build work with the squad (coder/reviewer through OpenRouter); the squad on another project (`squad init`, `squad key`) | [tools/squad/README.md](tools/squad/README.md), [skills/flow-tower-squad](skills/flow-tower-squad/SKILL.md) |

## Conventions

- English only, everywhere: code, docs, examples, commits. Exception: customer-facing sample documents for Italian customers (sales-pipeline quote/contract, invoicing-fic dunning letters), declared in their README.
- Never work on `main`: one branch per feature or issue (`feat/…`, `fix/…`) from an up-to-date `main`. The user merges, or asks Claude to. `main` is protected by the "Protect main" ruleset (PR + CI + CODEOWNERS review; the admin can merge their own PRs, nobody can push or force-push).
- Review before merge: every PR gets the review and security passes and the merge gate (`tools/squad/gate.mjs`) says READY. Never merge, or offer a bypass, while a review is pending. GitHub does not let the author approve their own PR, so the maintainer merges with `gh pr merge <n> --merge --admin`, only when they say so; Claude Code's auto mode refuses that command from the agent, so the maintainer runs it.
- The issue is the live record: open it before starting; post the plan (steps, files) and update it as steps land, with review findings kept or dropped and why, and the squad cost when it closes. Status that lives only in a chat is lost.
- Check before proposing (KISS, DRY, YAGNI): before a follow-up issue, an audit rule or a change, grep the examples, docs, code and open issues and count the real cases. Propose only what has at least one concrete case and no existing mechanism.
- Nothing private in the repo or on GitHub: issues, PRs, commits and docs never name a contributor's private projects, plans, machines or servers.
- Branch-first workspace policy: use Git branches in the existing checkout. Do not create extra worktrees, repository copies or per-task working folders unless the user explicitly authorizes an exception. Stop any viewer/server serving this checkout before switching branches; preserve uncommitted work before switching.
- Leave nothing behind: any explicitly authorized worktree, its `node_modules`, scratch servers and their folders live only as long as the work. After the merge, or when the work is dropped, `git worktree remove` it, delete the local branch and stop the servers. Before removing one, check it for uncommitted or unpushed work, and ask if it has any.
- Stacked PRs: merge bottom-up with merge commits; retarget the next PR to `main` *before* deleting a merged base branch (GitHub closes PRs whose base disappears).
- Towers before code: the first step of an issue updates the tower that models the part it changes (`examples/team-hub` for hub, satellite and sharing code; the example tower of a feature it shows; a tower mapping a changed doc, skill or catalogue) with the planned design, validated 0/0 and committed. After the code lands, compare the tower with the code line by line (a fresh read-only reviewer for a big tower), fix the drift, validate and audit again.
- Code goes through the dev squad ([skills/flow-tower-squad](skills/flow-tower-squad/SKILL.md)): Claude plans, writes the tower and the task files, and verifies; the squad writes every code change, even a one-liner. Docs and towers are written by Claude.
- A new tower ends with `flow-tower audit` (findings fixed from the code or listed in the report) and an offer of [flow-tower-optimize](skills/flow-tower-optimize/SKILL.md).
- Commit and push after every completed piece of work; then check CI (`gh pr checks`): local runs can pass on files git ignores.
- Commits follow Conventional Commits and are signed off (`git commit -s`, DCO; CI rejects unsigned commits). Contribution rules: [CONTRIBUTING.md](CONTRIBUTING.md).
- Update `CHANGELOG.md` under `[Unreleased]` (Added / Changed / Fixed / Security).
- Check current library docs (Context7) before using an API: React 19, r3f 9, drei 10, three 0.186, Vite 8, zod 4, TypeScript 7.
- Files under ~400 lines; plain functions over classes; comments only of the five kinds in [code-standards rule 7](tools/squad/skills/code-standards.md) (pstack): our own code that needs a *why* is renamed, extracted or typed instead; no `@ts-ignore`, `@ts-expect-error` or `eslint-disable` (`tests/no-suppressions.test.ts`).
- Schema change: `npm run schema`, then docs/schema.md and skills/flow-tower/reference.md.
- Examples: researched and realistic, real files behind every reference, 0 errors and 0 warnings (`tests/examples.test.ts`), README with sources, illustrative numbers labelled.
- Verify UI changes in a browser (Playwright screenshots), not only via typecheck. The [verify-flow-tower skill](.claude/skills/verify-flow-tower/SKILL.md) launches an isolated instance, drives it and keeps the evidence.

## Gotchas

- `.gitignore` has `*.log` with an exception for `examples/**/*.log`. The examples test fails on any git-ignored file under `examples/` (e.g. `.claude/settings.local.json`).
- vitest only collects `tests/**/*.test.ts`: examples ship sample `*.spec.ts` files.
- YAML: quote labeled edge shorthand (`- "a -> b [call]: label"`) and one-line map values containing commas or colons.
- `/api/events` must answer **204 with an empty body**: Claude Code HTTP hooks read a JSON body as a hook decision.
- Rendering is batched per layer (instanced meshes, LineSegments2, troika `BatchedText`). Never reintroduce per-node meshes or `<Text>`: 55 nodes dropped to 14 FPS that way.
- Never mutate zustand state in place (useSyncExternalStore loops). The live store is copy-on-write.
- The camera projection is offset to the free area between HUD panels (`scene/hudFrame.ts`): frame things with `fitScale`, not the raw viewport.
- CSS `zoom` (interface size) does not rescale `vh`/`vw`: use `var(--vh)` / `var(--vw)` in HUD styles.
- An empty env var counts as unset (`FLOW_TOWER_HUB=''` never overrides the config file): keep it that way in `src/server/config.ts`.
- The `token` in config.json is a **sender** credential (emit, satellite relay), never this server's secret: the server's secret is `FLOW_TOWER_TOKEN` or `tokens.json`.
- The hub lights only towers in its own library: events from a machine whose tower is not there match no node.
- A test that spawns `serve` or the CLI needs an explicit `{ timeout }` (see `tests/connect.test.ts`).
- The CLI server (`bin/flow-tower.js`: `npm run dev`, the e2e server, every `flow-tower` serve) loads `vite.config.ts` once and passes it inline, so editing `src/server/*` or `src/core/*` never restarts it: restart it by hand to run new server code. In-process restarts leaked the old server each time (#99, upstream Rolldown #10887).
- Some environments block shell commands containing `.env` or `pip install`: use `import { env } from 'node:process'` and file-edit tools.
- zsh does not word-split unquoted `$var`; use `${=var}`. `tools/squad/steps.sh` is bash since #176. The Linux test server has no zsh and Node 20 as `/usr/bin/node`: use `/opt/node22/bin` (`NODE=/opt/node22/bin/node` for `steps.sh`).
- On the test server, port 5317 is the live hub (the `flowtower` systemd service): run e2e and scratch servers on another port, never `reuseExistingServer` against it.
- `pkill -f "<pattern>"` also matches the shell running it when the pattern is in its own command line: kill by PID.
- If port 5317 is already listening (`ss -ltnp "sport = :5317"`), someone is using that server: never reuse it for tests, and never switch the branch of the checkout it serves (HMR would serve the other branch). Stop the server before switching branches in the existing checkout. Create a separate worktree only with explicit user authorization; use another port for any authorized scratch server.
- Temp files (#357): each vitest run gets its own `TMPDIR` (`tests/global-tmp.ts`), removed at the end, with leftovers over 24 h swept at the next start; `steps.sh` removes its output folder after ALL GREEN (a RED run keeps it) and its own folders older than 7 days; `run.mjs` writes role logs to `squad-logs/` beside the cost ledger (`SQUAD_LOGS` overrides, #453) and keeps the newest 200 or those under 14 days. Never point TMPDIR inside the repo: the examples viewer scans it and runs out of heap.
- A scratch server needs `FLOW_TOWER_HOME` set to an empty folder, or it reads the user's config and joins the hub as a satellite. Stop it by the PID on its port as soon as the check is done.
- e2e from a worktree: give it its own `node_modules` (`npm ci`; a symlinked one makes Vite answer 403 for fonts) and a scratch Playwright config, inside the worktree and removed after, that imports the worktree's config with another port, `reuseExistingServer: false` and `workers: 1`.
- Low memory (about 8 GB): run e2e with `--workers=1` (two workers were killed by the system), one squad chain at a time, and close scratch servers and browsers before long runs. Under load, the full check can fail on 5 s timeouts of unrelated tests: rerun those files alone before calling a step red.
- `steps.sh` commits only the step's own files and skips steps already committed (#353); a root file the step changes must be in `Files:`, or it is reported as `CHANGED, NOT COMMITTED`.
- Code passed to Playwright's `page.evaluate` runs as plain JS: no TypeScript syntax inside it (a generic became a comparison).
- `flow-tower export --pdf`, `flow-tower report` and the PDF menu's download (`GET /api/pdf`, which falls back to the print view without one) need a Playwright browser (`npx playwright install chromium`). The document's 3D figure is an SVG drawn from the layout (`src/app/doc/towerIso.ts`, #511): no WebGL, no GPU. A long line anywhere on the page (the files appendix was one) makes Chromium shrink the whole PDF: `e2e/doc-pdf.spec.ts` checks the page fits an A4 column.
- Headless Chrome renders WebGL in software even on a machine with a GPU. On a laptop with one, run the e2e suite with `FLOW_TOWER_E2E_GPU=1` (GPU flags for the Playwright project): the big towers (game-studio) time out at 180 s in software. CI stays without it.
- Tower files read only inside their project (git root or opened folder; `loader.ts` `projectOf`). A dogfood tower can use `root: ../..` because the repo is the project.
- Each server port has its own Vite cache (`node_modules/.vite/port-<port>`, set in `bin/flow-tower.js`): never point two servers at one cache, or open pages fail on renamed dependency chunks.
- E2E: Playwright's bundled Chromium does not run on macOS 13, so `playwright.config.ts` uses `channel: 'chrome'`. Tests read state through `window.__flowTower.store` (dev only). Never edit `src/` or `examples/` while `npm run e2e` runs: HMR and library reloads make it flaky. Playwright empties `test-results/` at start: do not redirect output there. A CLI `--reporter` replaces the config reporters, so `examples/release-auditor/reports/e2e.log` is only written by a plain `npm run e2e`; commit it only from a full run. E2E specs cannot import app modules that load font files (`theme.ts` and what imports it): Node has no loader for `.woff`.

## Commands

`npm run dev` · `npm run check` · `npm run build:demo` (static demo in `dist-demo/`, deployed to GitHub Pages by `.github/workflows/pages.yml` on every push to main) · `npm run e2e` (Playwright, installed Chrome; reuses a running dev server) · `npm run simulate -- <project>` · `npm run stress -- <layers> <nodes>` · `node bin/flow-tower.js validate <path> --json`
