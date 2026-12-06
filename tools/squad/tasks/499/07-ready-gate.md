# 499-07: ready.mjs, the gate before the experts

Rules: English only; edit only Files; plain functions, comments say why; JavaScript ESM in the scripts, TypeScript under vitest in the tests, no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. New test file only; never rewrite another test. Verify: run tests/devops-studio-ready.test.ts and tests/devops-studio-plan.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Read first: examples/devops-studio/scripts/plan.mjs (how a script reads facts.json and its CLI), examples/devops-studio/scripts/scanners.mjs (lines 28-45 and 115-125: `repo.scanners[name]` is `{ ran: true, findings }` or `{ ran: false, reason }`), examples/devops-studio/scripts/facts.d.mts (`ManifestFact` has `lockfile: string | null`; `facts.repos[]` has `name`, `manifests`), examples/devops-studio/scripts/repos.d.mts (the .d.mts style).

Why: a measured run went to the experts without the team's plan (plan.mjs never ran) and without osv-scanner (not installed: `{ ran: false, reason: 'not installed' }`), so the report planned two days for advisories the lockfile had already passed. The tower node `inventory.ready` (examples/devops-studio/devops-studio.tower.yaml) is the design.

1. New `examples/devops-studio/scripts/ready.mjs`, exporting `missing(facts)` which returns an array of strings, one per gap, in this order:
   - `no team plan: run plan.mjs` when `facts.plan` is absent;
   - for each repo in `facts.repos`: `<name>: no scanner results` when `repo.scanners` is absent or empty;
   - for each repo with at least one manifest whose `lockfile` is not null: `<name>: osv-scanner did not run (<reason>)` when `repo.scanners['osv-scanner']?.ran !== true` (reason `absent` when the entry is missing);
   - for each repo: `<name>: gitleaks did not run (<reason>)` under the same rule for `gitleaks`.
   CLI: `node ready.mjs <facts.json> [--allow]`. No gaps: print `ready` and exit 0. Gaps: print each on its own line; exit 1, or exit 0 with `--allow` after printing `allowed: record these in "About this review"`. A missing or unreadable file, or no argument: print `usage: ready.mjs <facts.json> [--allow]` and exit 2.
2. New `examples/devops-studio/scripts/ready.d.mts`: `export function missing(facts: unknown): string[];`.
3. New `tests/devops-studio-ready.test.ts` (temp folders removed in `afterAll` with `rmSync(dir, { recursive: true, force: true })`):
   - complete facts (plan present; one repo with a lockfile and both scanners `{ ran: true, findings: [] }`) gives `[]`, and the CLI prints `ready` and exits 0;
   - no `plan` gives `['no team plan: run plan.mjs']`;
   - a repo with a lockfile and `osv-scanner: { ran: false, reason: 'not installed' }` gives `api: osv-scanner did not run (not installed)`;
   - a repo with no lockfile and no osv-scanner entry gives no osv-scanner line;
   - the CLI exits 1 on gaps, and 0 with `--allow` printing the `allowed:` line;
   - no argument exits 2 with the usage line.

Files: examples/devops-studio/scripts/ready.mjs+, examples/devops-studio/scripts/ready.d.mts+, tests/devops-studio-ready.test.ts+

Continuation (the first attempt was red only on typecheck; keep that work): `npm run check` fails with tests/devops-studio-ready.test.ts(40,56): error TS2322: Type '{ path: string; kind: string; dependencies: number; lockfile: null; }' is not assignable to type '{ path: string; kind: string; dependencies: number; lockfile: string; }'. Type the manifests the helper `repo(...)` takes so `lockfile` is `string | null` (import `ManifestFact` from examples/devops-studio/scripts/facts.d.mts, or annotate the `bare` and locked manifests), change nothing else, and run `npx tsc --noEmit -p .` on that file's project to confirm.
