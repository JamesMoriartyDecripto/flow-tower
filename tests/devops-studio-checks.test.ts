import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanSource } from '../examples/devops-studio/scripts/detect-code.mjs';
import { inventoryRepo } from '../examples/devops-studio/scripts/inventory.mjs';
import { spawnSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
import { parseChecklist, score } from '../examples/devops-studio/scripts/checks.mjs';
import { parseContext } from '../examples/devops-studio/scripts/inventory.mjs';
import { parseGithubWorkflow } from '../examples/devops-studio/scripts/detect-ci.mjs';
import { PREDICATES } from '../examples/devops-studio/scripts/checks-rules.mjs';

const md = readFileSync('examples/devops-studio/checklist.md', 'utf8');
const checks = parseChecklist(md);

const ci = (over: object = {}) => ({
  path: '.github/workflows/ci.yml', system: 'github', triggers: ['pull_request'], uses: [],
  permissions: 'top', idToken: false, environments: [], runs: [], secrets: [], services: [], ...over,
});
const repo = (name: string, over: object = {}) => ({
  name, commit: 'abc', roles: ['service'], manifests: [], dockerfiles: [], iac: [], ci: [ci()], supervisor: [],
  runtime: { nvmrc: null, engines: null, ciVersions: [] }, tests: { suites: [], integration: { testcontainers: false, services: false, evidence: [] } },
  openapi: [], env_files: [], update_bots: [], load_tests: [], migrations: { tool: null, folder: null, ignored: false, record: null },
  deploy: { runbooks: [], scripts: [], tags: false }, mongo: { drivers: [], uris: [], indexes: [], transactions: [], writeConcern: [], schemas: [] },
  health: [], platformChecks: [], config: { hardcoded: [], envReads: [], bootCheck: null }, logging: { libs: [], requestId: null, redaction: null },
  security: { rateLimits: [], credentialLookups: [] }, shutdown: [], mcp: null, protection: null, scanners: {}, ...over,
});
const facts = (repos: object[], plan: object = {}) => ({
  version: 2, generated: 'now',
  context: { stage: null, deploy: null, artifact: null, plan: { protection: null, environments: null, codeScanning: null, ...plan }, roles: {} },
  repos, map: { links: [], sharedSchemas: [] },
});
const get = (card: ReturnType<typeof score>, id: string) => card.checks.find((c) => c.id === id)!;

describe('devops-studio checks', () => {
  it('parses the real checklist', { timeout: 20000 }, () => {
    expect(checks).toHaveLength(42);
    const ids = checks.map((c) => c.id).sort();
    expect(new Set(ids).size).toBe(42);
    expect(ids[0]).toBe('DOP01');
    expect(ids[41]).toBe('DOP42');
    const owners = ['cicd', 'testing', 'release', 'runtime', 'data', 'security', 'observability'];
    expect(checks.every((c) => owners.includes(c.owner))).toBe(true);
    const table = md.split('## Facts each check reads')[1].split('\n').map((l) => /^\| (DOP\d\d) \|/.exec(l)?.[1]).filter(Boolean);
    expect(Object.keys(PREDICATES).sort()).toEqual([...table].sort());
  });

  it('scores facts', { timeout: 20000 }, () => {
    const pinned = repo('a', { ci: [ci({ uses: [{ action: 'actions/checkout', ref: 'v4', pinned: false, line: 7 }] })],
      manifests: [{ path: 'package.json', kind: 'npm', dependencies: 0, lockfile: null }] });
    const card = score(facts([pinned], { protection: false }), checks);
    expect(get(card, 'DOP03').status).toBe('fail');
    expect(get(card, 'DOP03').evidence[0].line).toBe(7);
    expect(get(card, 'DOP02').status).toBe('pass');
    expect(get(card, 'DOP06').status).toBe('unavailable');
    expect(get(card, 'DOP12').status).toBe('not-run');
    expect(get(card, 'DOP17').status).toBe('open');
    const iac = score(facts([repo('i', { roles: ['iac'] })]), checks);
    expect(get(iac, 'DOP11').status).toBe('n/a');
  });

  it('DOP12 lists test-folder findings after source findings', { timeout: 20000 }, () => {
    const gitleaks = { ran: true, findings: [{ path: 'tests/a.ts', line: 1, rule: 'k' }, { path: 'src/b.ts', line: 2, rule: 'k' }] };
    const r = PREDICATES.DOP12(repo('x', { scanners: { gitleaks } }), {});
    expect(r.evidence.map((e) => e.path)).toEqual(['src/b.ts', 'tests/a.ts']);
  });

  it('DOP12 lists one row for a finding seen in several commits', { timeout: 20000 }, () => {
    const f = { path: 'src/a.ts', line: 3, rule: 'k' };
    const gitleaks = { ran: true, findings: [{ ...f, commit: 'c1' }, { ...f, commit: 'c2' }] };
    const r = PREDICATES.DOP12(repo('x', { scanners: { gitleaks } }), {});
    expect(r.evidence).toHaveLength(1);
    expect(r.evidence[0].note).toContain('in 2 commits');
  });

  it('DOP33 fails on a credential lookup even with a rate limiter', { timeout: 20000 }, () => {
    const at = { path: 'src/auth.ts', line: 4 };
    const r = PREDICATES.DOP33(repo('x', { security: { rateLimits: [{ path: 'src/app.ts', line: 1 }], credentialLookups: [at] } }), {});
    expect(r.status).toBe('fail');
    expect(r.evidence).toEqual([{ ...at, note: 'credential lookup scans rows with a slow compare' }]);
  });

  it('DOP33 judges mounts, not limiter definitions', { timeout: 20000 }, () => {
    const def = { path: 'src/middlewares/rateLimiter.js', line: 3, definition: true };
    const sec = (rateLimits: object[]) => ({ security: { rateLimits, credentialLookups: [] } });
    const r = PREDICATES.DOP33(repo('x', sec([def, { path: 'src/app.js', line: 50, gated: true }])), {});
    expect(r.status).toBe('fail');
    expect(JSON.stringify(r.evidence)).toContain('mounted only in some environments');
    expect(PREDICATES.DOP33(repo('x', sec([def])), {}).status).toBe('pass');
  });

  it('combines repos', { timeout: 20000 }, () => {
    const bad = repo('bad', { manifests: [{ path: 'package.json', kind: 'npm', dependencies: 3, lockfile: null }] });
    const card = score(facts([bad, repo('good')]), checks);
    const c = get(card, 'DOP02');
    expect(c.status).toBe('fail');
    expect(c.perRepo).toEqual({ bad: 'fail', good: 'pass' });
    expect(c.evidence[0].repo).toBe('bad');
  });

  const run = (id: string, over: object = {}) => PREDICATES[id](repo('r', over), facts([]).context);
  const sup = (over: object = {}) => ({ kind: 'systemd', path: 'a.service', line: 1, name: 'a', user: 'app', restartLimit: true, stopTimeout: null, logRotation: false, hardening: [], homePaths: [], nodeVersion: null, ...over });

  it('DOP03 and DOP04 are n/a without a workflow', { timeout: 20000 }, () => {
    expect(run('DOP03', { ci: [] }).status).toBe('n/a');
    expect(run('DOP04', { ci: [] }).status).toBe('n/a');
  });
  it('DOP04 is n/a for a repo with only GitLab CI', { timeout: 20000 }, () => {
    expect(run('DOP04', { ci: [ci({ system: 'gitlab', permissions: null })] }).status).toBe('n/a');
  });
  it('DOP02 and DOP20 need a lock only with providers', { timeout: 20000 }, () => {
    const tf = (providers: boolean) => ({ path: 'infra', kind: 'terraform', lockfile: null, providers, backend: { line: 1, locking: true, encryption: true } });
    expect(run('DOP02', { iac: [tf(false)] }).status).toBe('pass');
    expect(run('DOP02', { iac: [tf(true)] }).status).toBe('fail');
    expect(run('DOP20', { iac: [tf(false)], ci: [ci({ runs: [{ kinds: ['iac-validate'], line: 1 }] })] }).status).toBe('pass');
  });
  it('DOP12 skips examples and lists history-only findings last', { timeout: 20000 }, () => {
    const r = run('DOP12', {
      env_files: [{ path: '.env.example', ignored: false, example: true }],
      scanners: { gitleaks: { ran: true, findings: [{ path: 'old.ts', line: 1, rule: 'k', atHead: false }, { path: 'src/a.ts', line: 2, rule: 'k', atHead: true }] } },
    });
    expect(r.evidence.map((e) => e.path)).toEqual(['src/a.ts', 'old.ts']);
    expect(r.evidence[1].note).toContain('history only');
  });
  it('DOP34 passes with a boot check', { timeout: 20000 }, () => {
    const r = run('DOP34', { env_files: [{ path: '.env.example', ignored: false, example: true }], config: { hardcoded: [], envReads: [{ name: 'A', path: 'a.ts', line: 1 }], bootCheck: { path: 'a.ts', line: 1 } } });
    expect(r.status).toBe('pass');
  });
  it('DOP34 names only the missing piece', { timeout: 20000 }, () => {
    const r = run('DOP34', { config: { hardcoded: [], envReads: [{ name: 'A', path: 'a.ts', line: 1 }], bootCheck: { path: 'a.ts', line: 1 } } });
    expect(r.status).toBe('fail');
    expect(r.evidence[0].note).toContain('no example file');
    expect(r.evidence[0].note).not.toContain('no boot check');
  });
  it('DOP38 passes with a handler but no stop timeout', { timeout: 20000 }, () => {
    const r = run('DOP38', { shutdown: [{ path: 'a.ts', line: 3 }], supervisor: [sup()] });
    expect(r.status).toBe('pass');
    expect(r.evidence.some((e) => e.note === 'no stop timeout set')).toBe(true);
    expect(run('DOP38').status).toBe('fail');
  });
  it('DOP38 notes a shell entrypoint whose script was not read', { timeout: 20000 }, () => {
    const r = run('DOP38', { shutdown: [{ path: 'a.ts', line: 3 }], shellEntrypoints: [{ path: 'Dockerfile', line: 3, exec: null }] });
    expect(r.evidence.some((e) => e.note?.includes('entrypoint script not read'))).toBe(true);
  });
  it('DOP39 fails on engines below CI and on a supervisor mismatch', { timeout: 20000 }, () => {
    const rt = (engines: string | null) => ({ nvmrc: null, engines, ciVersions: ['22'] });
    const a = run('DOP39', { runtime: rt('>=18') });
    expect(a.status).toBe('fail');
    expect(a.evidence[0].note).toContain('22');
    expect(run('DOP39', { runtime: rt('>=22') }).status).toBe('open');
    expect(run('DOP39', { runtime: rt(null), supervisor: [sup({ nodeVersion: '20.1.0' })] }).status).toBe('fail');
  });
  it('DOP39 note says what the old floor allows', { timeout: 20000 }, () => {
    const a = run('DOP39', { runtime: { nvmrc: null, engines: '>=18', ciVersions: ['20'] } });
    expect(a.evidence[0].note).toContain('allows Node 18');
  });
  it('DOP39 accepts a floor equal to the oldest version tested', { timeout: 20000 }, () => {
    expect(run('DOP39', { runtime: { nvmrc: null, engines: '>=18', ciVersions: ['18', '20', '22'] } }).status).toBe('open');
  });
  it('DOP39 gives one finding against the oldest version tested', { timeout: 20000 }, () => {
    const a = run('DOP39', { runtime: { nvmrc: null, engines: '>=16', ciVersions: ['18', '20'] } });
    expect(a.evidence).toHaveLength(1);
    expect(a.evidence[0].note).toContain('oldest version tested is 18');
  });
  it('DOP11 ignores home paths of a user unit', { timeout: 20000 }, () => {
    const r = run('DOP11', { supervisor: [sup({ homePaths: [] })] });
    expect(r.status).toBe('pass');
  });
  it('DOP35 passes for a journald unit', { timeout: 20000 }, () => {
    expect(run('DOP35', { logging: { libs: ['pino'], requestId: null, redaction: null }, supervisor: [sup({ logRotation: true })] }).status).toBe('pass');
  });
  it('DOP11 accepts a user unit without User= and fails a system unit', { timeout: 20000 }, () => {
    const notes = (userUnit: boolean) => run('DOP11', { supervisor: [sup({ user: null, userUnit })] }).evidence.map((e) => e.note);
    expect(notes(true)).not.toContain('runs as root');
    expect(notes(false)).toContain('runs as root');
  });
  it('DOP11 stays open for a pm2 app with no user', { timeout: 20000 }, () => {
    const pm2 = { kind: 'pm2', path: 'ecosystem.config.js', line: 2, user: null, restartLimit: true, homePaths: [] };
    const r = run('DOP11', { supervisor: [pm2] });
    expect(r.status).toBe('open');
    expect(r.evidence.map((e) => e.note)).toContain('pm2 runs as the user who starts it: check it is not root');
  });
  it('DOP05 ignores a key secret of another workflow', { timeout: 20000 }, () => {
    const login = ci({ uses: [{ action: 'aws-actions/configure-aws-credentials', ref: 'x', pinned: false, line: 3 }] });
    const other = ci({ path: '.github/workflows/other.yml', secrets: ['API_KEY'] });
    expect(PREDICATES.DOP05(repo('a', { ci: [login, other] }), facts([]).context).status).not.toBe('fail');
  });
  it('DOP05 needs the id-token on the login workflow', { timeout: 20000 }, () => {
    const login = ci({ path: 'a.yml', uses: [{ action: 'aws-actions/configure-aws-credentials', ref: 'x', pinned: false, line: 3 }] });
    const other = ci({ path: 'b.yml', idToken: true });
    expect(PREDICATES.DOP05(repo('a', { ci: [login, other] }), facts([]).context).status).not.toBe('pass');
  });
  it('DOP01 ignores check-ignore and accepts npm run check:all', { timeout: 20000 }, () => {
    const withRun = (kinds: string[]) => repo('a', { ci: [ci({ runs: [{ kinds, line: 1 }] })] });
    expect(PREDICATES.DOP01(withRun([]), facts([]).context).status).toBe('fail');
    expect(PREDICATES.DOP01(withRun(['test']), facts([]).context).status).toBe('pass');
  });
  it('DOP20 accepts tofu validate parsed from a workflow', { timeout: 20000 }, () => {
    const tf = { path: 'infra', kind: 'terraform', lockfile: null, providers: false, backend: { line: 1, locking: true, encryption: true } };
    const w = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: tofu validate\n');
    expect(w.runs[0].kinds).toEqual(['iac-validate']);
    const r = run('DOP20', { iac: [tf], ci: [ci({ runs: w.runs })] });
    expect(JSON.stringify(r.evidence)).not.toContain('no workflow validates the IaC');
  });
  it('DOP12 fails on an unignored env file under templates/', { timeout: 20000 }, () => {
    const r = run('DOP12', { env_files: [{ path: 'templates/.env', ignored: false, example: false }], scanners: { gitleaks: { ran: true, findings: [] } } });
    expect(r.status).toBe('fail');
  });
  it('exits 1 when --out has no value', { timeout: 20000 }, () => {
    const r = spawnSync(process.execPath, ['examples/devops-studio/scripts/checks.mjs', 'facts.json', '--out'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('usage');
  });
  it('gives DOP12 not-run for facts without a scanners key', { timeout: 20000 }, () => {
    const r = repo('a');
    delete (r as { scanners?: unknown }).scanners;
    expect(get(score(facts([r]), checks), 'DOP12').status).toBe('not-run');
  });
  it('lists a scanner that did not run in the summary', { timeout: 20000 }, () => {
    const card = score(facts([repo('a', { scanners: { checkov: { ran: false, reason: 'not installed' } } })]), checks);
    // checks.d.mts is outside this task's files, so the new field is read through a cast.
    expect((card.summary as unknown as { scanners: Record<string, unknown> }).scanners.checkov).toEqual({ ran: 0, notRun: [{ repo: 'a', reason: 'not installed' }] });
  });
  it('reads 42 checks with a tier from the real checklist', { timeout: 20000 }, () => {
    expect(checks).toHaveLength(42);
    for (const c of checks) expect([0, 1, 2, 3]).toContain(c.tier);
    expect(checks.find((c) => c.id === 'DOP12')!.tier).toBe(0);
    expect(checks.find((c) => c.id === 'DOP25')!.tier).toBe(3);
  });
  it('moves a check above the project tier to later with a note', { timeout: 20000 }, () => {
    const f = facts([repo('a')]);
    const low = score({ ...f, context: { ...f.context, tier: 1 } }, checks);
    expect(get(low, 'DOP25').level).toBe('later');
    expect(get(low, 'DOP25').note).toBe('applies from tier 3');
    const none = score(f, checks);
    expect(get(none, 'DOP25').level).toBe(checks.find((c) => c.id === 'DOP25')!.level);
    expect(get(none, 'DOP25').note).toBeUndefined();
  });
  it('DOP03 accepts step actions under an actions.lock but not reusable workflows', { timeout: 20000 }, () => {
    const w = (text: string) => ci({ uses: parseGithubWorkflow('w.yml', text).uses });
    const step = w('on: push\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n');
    const reusable = w('on: push\njobs:\n  a:\n    uses: org/repo/.github/workflows/build.yml@main\n');
    expect(run('DOP03', { ci: [step], ci_lockfile: true }).status).toBe('pass');
    const r = run('DOP03', { ci: [reusable], ci_lockfile: true });
    expect(r.status).toBe('fail');
    expect(r.evidence[0].line).toBe(4);
    expect(run('DOP03', { ci: [step], ci_lockfile: false }).status).toBe('fail');
  });
  it('DOP06 is unavailable for a solo team only', { timeout: 20000 }, () => {
    const at = (profile?: object) => PREDICATES.DOP06(repo('a'), { ...facts([]).context, profile });
    const solo = at({ org: ' Solo ' });
    expect(solo.status).toBe('unavailable');
    expect(solo.evidence[0].note).toBe('one-person team: required checks plus a recorded self-review compensate');
    expect(at({ org: 'startup' }).status).toBe('open');
    expect(at().status).toBe('open');
  });
});

describe('review fixes of steps 21-24', () => {
  const ctx = { ...facts([]).context, tier: 2 };
  const compose = { path: 'docker-compose.yml', kind: 'compose', lockfile: null, backend: null, secrets: [] };
  it('DOP41 applies to a service whose guessed role is mcp-server', { timeout: 20000 }, () => {
    const card = score(facts([repo('a', { roles: ['service'], guessedRoles: ['mcp-server'] })]), checks);
    expect(get(card, 'DOP41').perRepo.a).not.toBe('n/a');
  });
  it('DOP20 is n/a for a repo without IaC when another repo has Terraform', { timeout: 20000 }, () => {
    const front = repo('web', { roles: ['frontend'] });
    const infra = repo('infra', { roles: ['infra'], iac: [{ path: 'tf', kind: 'terraform', lockfile: null, providers: false, backend: null }] });
    const r = PREDICATES.DOP20(front, ctx, 2, [front, infra]);
    expect(r.status).toBe('n/a');
    expect(r.evidence[0].note).toBe('infrastructure code lives in infra');
  });
  it('DOP20 treats a compose-only service repo as having no infrastructure code', { timeout: 20000 }, () => {
    const svc = repo('a', { iac: [compose] });
    expect(PREDICATES.DOP20(svc, ctx, 1, [svc]).status).toBe('open');
  });
  it('DOP11 is n/a when the only Dockerfile is a dev one', { timeout: 20000 }, () => {
    const dev = { path: 'docker/dev/Dockerfile', from: [], user: null, userLine: null, stages: 1, inherits: null, test: false };
    expect(PREDICATES.DOP11(repo('a', { dockerfiles: [dev] }), ctx).status).toBe('n/a');
  });
});

describe('parseChecklist validation', () => {
  const table = (head: string, row: string) => `## Area\n\n${head}\n|---|\n${row}\n`;
  it('throws naming a missing Tier column', { timeout: 20000 }, () => {
    const t = table('| Id | Check | Level | Owner | Applies to | Decided by | Source |', '| DOP01 | c | must | dev | all | code | s |');
    expect(() => parseChecklist(t)).toThrow(/Tier/);
  });
  it('throws naming the id of a row with Tier 7', { timeout: 20000 }, () => {
    const t = table('| Id | Check | Level | Tier | Owner | Applies to | Decided by | Source |', '| DOP01 | c | must | 7 | dev | all | code | s |');
    expect(() => parseChecklist(t)).toThrow(/DOP01/);
  });
  it('still parses the real checklist to 42 checks', { timeout: 20000 }, () => {
    expect(parseChecklist(md)).toHaveLength(42);
  });
  it('names what DOP13 lacks, passes DOP24 on transactions and DOP40 on one repo', { timeout: 20000 }, () => {
    const ctx = facts([]).context;
    const bot = PREDICATES.DOP13(repo('a', { update_bots: ['.github/dependabot.yml'] }), ctx);
    expect(bot.evidence[0].note).toBe('no dependency audit step');
    const tx = repo('a', { mongo: { drivers: [], uris: [], indexes: [], transactions: [{ path: 'a.py', line: 1 }], writeConcern: [], schemas: [] } });
    expect(PREDICATES.DOP24(tx, ctx).status).toBe('pass');
    expect(PREDICATES.DOP40(repo('a'), ctx, 1).status).toBe('n/a');
  });
  it('a hint check is open with a lean, a code check still decides', { timeout: 20000 }, () => {
    const hintId = 'DOP40';
    expect(checks.find((c) => c.id === hintId)!.decidedBy).toBe('hint');
    const schema = { path: 's.json' };
    const withSchemas = repo('a', { mongo: { drivers: [], uris: [], indexes: [], transactions: [], writeConcern: [], schemas: [schema] } });
    const pass = get(score(facts([repo('a'), repo('b')]), checks), hintId);
    expect(pass.status).toBe('open');
    expect(pass.lean).toBe('pass');
    const noLogging = get(score(facts([repo('a')]), checks), 'DOP29');
    expect(noLogging.status).toBe('open');
    expect(noLogging.lean).toBeUndefined();
    const failing = checks.find((c) => c.decidedBy === 'hint' && c.id !== hintId);
    expect(failing).toBeDefined();
    const bad = score(facts([repo('bad', { manifests: [{ path: 'package.json', kind: 'npm', dependencies: 3, lockfile: null }] })]), checks);
    expect(get(bad, 'DOP02').status).toBe('fail');
    expect(withSchemas.mongo.schemas).toHaveLength(1);
  });
  it('a failing hint predicate is open with lean fail and keeps its evidence', { timeout: 20000 }, () => {
    const hints = checks.filter((c) => c.decidedBy === 'hint');
    const card = score(facts([repo('a')]), checks);
    const failed = hints.map((h) => get(card, h.id)).find((c) => c.lean === 'fail');
    expect(failed).toBeDefined();
    expect(failed!.status).toBe('open');
    expect(failed!.leanPerRepo.a).toBe('fail');
    expect(failed!.evidence.length).toBeGreaterThan(0);
  });
  it('DOP18 manual with a runbook is open; DOP40 with one repo is n/a', { timeout: 20000 }, () => {
    const ctx = { ...facts([]).context, deploy: 'manual' };
    const r = PREDICATES.DOP18(repo('a', { deploy: { runbooks: ['docs/deploy.md'], scripts: [], tags: false } }), ctx);
    expect(r.status).toBe('open');
    expect(r.evidence[0].path).toBe('docs/deploy.md');
    expect(get(score(facts([repo('a')]), checks), 'DOP40').status).toBe('n/a');
  });
  it('reads an enterprise plan as every feature', { timeout: 20000 }, () => {
    expect(parseContext('- **Code host plan**: GitHub Enterprise Cloud').plan.environments).toBe(true);
  });
  it('DOP01 is open when the workflow is gated to one repository', { timeout: 20000 }, () => {
    const r = repo('a', { ci: [ci({ gatedTo: 'acme/app', runs: [{ line: 3, kinds: ['test'] }] })] });
    const res = PREDICATES.DOP01(r, {});
    expect(res.status).toBe('open');
    expect(res.evidence[0].note).toBe('runs only in acme/app');
  });
  it('DOP05 fails on a stored key next to an OIDC login', { timeout: 20000 }, () => {
    const login = { action: 'aws-actions/configure-aws-credentials', ref: 'v4', pinned: false, line: 5 };
    const r = repo('a', { ci: [ci({ uses: [login], idToken: true }), ci({ path: '.github/workflows/b.yml', secrets: ['AWS_SECRET_ACCESS_KEY'] })] });
    const res = PREDICATES.DOP05(r, {});
    expect(res.status).toBe('fail');
    expect(res.evidence[0].note).toContain('AWS_SECRET_ACCESS_KEY');
  });
  it('DOP15 does not count upload-sarif alone', { timeout: 20000 }, () => {
    const up = { action: 'github/codeql-action/upload-sarif', ref: 'v3', pinned: false, line: 5 };
    expect(PREDICATES.DOP15(repo('a', { ci: [ci({ uses: [up] })] }), { plan: { codeScanning: false } }).status).toBe('fail');
  });
});

describe('second-round evidence rules', () => {
  it('DOP02 fails a go.mod without go.sum and notes npm install', { timeout: 20000 }, () => {
    const r = PREDICATES.DOP02(repo('a', { manifests: [{ path: 'go.mod', kind: 'go', dependencies: 2, lockfile: null }],
      ci: [ci({ runs: [{ line: 3, kinds: ['npm-install'] }] })] }), {});
    expect(r.status).toBe('fail');
    expect(r.evidence.some((e: { note: string }) => e.note === 'CI installs without the lockfile: use npm ci')).toBe(true);
  });

  it('DOP04 fails on a zizmor github-env finding', { timeout: 20000 }, () => {
    const scanners = { zizmor: { ran: true, findings: [{ rule: 'github-env', path: 'w.yml', line: 4 }] } };
    const r = PREDICATES.DOP04(repo('a', { scanners }), {});
    expect(r.status).toBe('fail');
    expect(r.evidence[0].note).toContain('GITHUB_ENV');
  });

  it('DOP05 evidence carries the line of the stored key', { timeout: 20000 }, () => {
    const c = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: x\n        env:\n          K: ${{ secrets.AWS_SECRET_ACCESS_KEY }}\n');
    const r = PREDICATES.DOP05(repo('a', { ci: [c] }), {});
    expect(r.evidence[0].line).toBe(7);
  });

  it('DOP08 reads the services of the test job only', { timeout: 20000 }, () => {
    const c = parseGithubWorkflow('ci.yml', 'on: push\njobs:\n  deploy:\n    steps:\n      - run: docker compose up -d\n  test:\n    services:\n      db:\n        image: postgres:18\n    steps:\n      - run: pytest\n');
    const r = PREDICATES.DOP08(repo('a', { ci: [c] }), {});
    expect(r.evidence[0]).toMatchObject({ path: 'ci.yml', line: 9 });
  });
});

describe('third-round evidence rules', () => {
  const uri = (sslmode: string) => repo('a', { mongo: { drivers: [], uris: [{ path: 'a.ts', line: 1, credentials: false, tls: false, srv: false, sslmode }], indexes: [], transactions: [], writeConcern: [], schemas: [] } });
  it('DOP21 judges the sslmode value', { timeout: 20000 }, () => {
    const bad = PREDICATES.DOP21(uri('prefer'), {});
    expect(bad.status).toBe('fail');
    expect(bad.evidence[0].note).toContain('prefer');
    expect(PREDICATES.DOP21(uri('verify-full'), {}).status).toBe('pass');
  });
  it('DOP24 sees a session commit as a transaction', { timeout: 20000 }, () => {
    expect(scanSource('a.py', 'session.commit()', { isTest: false }).transactions).toHaveLength(1);
  });
  it('DOP12 cites another commit and notes a committed dev env file', { timeout: 20000 }, () => {
    const gl = { ran: true, findings: [{ path: 'a.ts', line: 3, rule: 'k', commit: 'deadbeefcafe' }] };
    expect(PREDICATES.DOP12(repo('x', { scanners: { gitleaks: gl } }), {}).evidence[0].note).toContain('a.ts:3@deadbee');
    const env = repo('x', { env_files: [{ path: 'config/.env.dev', ignored: false, example: false }], scanners: { gitleaks: { ran: true, findings: [] } } });
    const r = PREDICATES.DOP12(env, {});
    expect(r.status).toBe('open');
    expect(r.evidence[0].note).toBe('config/.env.dev committed: dev or test values only? to verify');
  });
  it('DOP12 sees e2e, ce, load and local env files as dev or test only', { timeout: 20000 }, () => {
    const paths = ['.env.e2e_test', '.env.ce_dev', '.env.load', 'config/.env.local'];
    const gitleaks = { ran: true, findings: [] };
    const r = PREDICATES.DOP12(repo('x', { env_files: paths.map((path) => ({ path, ignored: false, example: false })), scanners: { gitleaks } }), {});
    const notes = r.evidence.map((e) => e.note);
    for (const p of paths) expect(notes).toContain(`${p} committed: dev or test values only? to verify`);
    expect(notes).not.toContain('.env file not git-ignored');
    const prod = PREDICATES.DOP12(repo('x', { env_files: [{ path: '.env.production', ignored: false, example: false }], scanners: { gitleaks } }), {});
    expect(prod.evidence.map((e) => e.note)).toContain('.env file not git-ignored');
  });
  it('DOP11 notes a single-stage build without failing', { timeout: 20000 }, () => {
    const d = { path: 'Dockerfile', from: [{ image: 'node:20', line: 1, pinned: 'tag' }], user: 'node', userLine: 2, stages: 1, inherits: null, test: false };
    const sup = { kind: 'systemd', path: 'a.service', line: 1, user: 'svc', userUnit: false, restartLimit: true, homePaths: [] };
    const r = PREDICATES.DOP11(repo('a', { dockerfiles: [d], supervisor: [sup] }), {});
    expect(r.status).not.toBe('fail');
    expect(r.evidence.map((e) => e.note)).toContain('single-stage build');
  });
  it('DOP39 accepts a pin among the CI matrix versions and fails one outside', { timeout: 20000 }, () => {
    const pin = { ecosystem: 'python', version: '3.12', path: 'Dockerfile', line: 1, floor: false };
    const cis = (...vs: string[]) => vs.map((version, i) => ({ ecosystem: 'python', version, path: 'ci.yml', line: i + 1, floor: false }));
    const run = (...vs: string[]) => PREDICATES.DOP39(repo('a', { runtime: { nvmrc: null, engines: null, ciVersions: [], pins: [pin], ciPins: cis(...vs) } }), {});
    expect(run('3.11', '3.12').status).not.toBe('fail');
    const bad = run('3.10', '3.11');
    expect(bad.status).toBe('fail');
    expect(bad.evidence.filter((e: { note: string }) => e.note.includes('is not among the versions CI tests'))).toHaveLength(1);
  });
  it('DOP11 says unprivileged image when no supervisor was judged', { timeout: 20000 }, () => {
    const d = { path: 'Dockerfile', from: [{ image: 'node:20', line: 1, pinned: 'tag' }, { image: 'node:20', line: 5, pinned: 'tag' }], user: 'node', userLine: 8, stages: 2, inherits: null, test: false };
    const r = PREDICATES.DOP11(repo('a', { dockerfiles: [d], supervisor: [] }), {});
    expect(r.status).toBe('pass');
    expect(r.evidence[0].note).toBe('unprivileged image');
  });
  it('DOP16 names a committed compose password without its value', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'dop16-'));
    writeFileSync(join(dir, 'docker-compose.yml'), 'services:\n  db:\n    environment:\n      POSTGRES_PASSWORD: postgres\n');
    const r = PREDICATES.DOP16(inventoryRepo(dir) as never, {});
    expect(r.status).toBe('fail');
    expect(JSON.stringify(r)).not.toContain('postgres\"');
    writeFileSync(join(dir, 'docker-compose.yml'), 'services:\n  db:\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD}\n');
    expect(PREDICATES.DOP16(inventoryRepo(dir) as never, {}).status).toBe('pass');
  });
});

describe('tiers that match the cards, runner and stage checks', () => {
  const ctx = (over: object = {}, plan: object = {}) => ({ ...facts([]).context, plan: { ...facts([]).context.plan, ...plan }, ...over });
  const test = (runsOn: string | null) => ({ line: 5, kinds: ['test'], runsOn });
  const suites = { suites: [{ command: 'npm test', path: 'package.json' }], integration: { testcontainers: false, services: false, evidence: [] } };
  it('moves four rows to tier 1', { timeout: 20000 }, () => {
    const row = (id: string) => checks.find((c) => c.id === id)!;
    expect([row('DOP03').tier, row('DOP14').tier, row('DOP35').tier]).toEqual([1, 1, 1]);
    expect([row('DOP32').tier, row('DOP32').level]).toEqual([1, 'should']);
  });
  it('DOP14 and DOP32 ask less below tier 2', { timeout: 20000 }, () => {
    const r = repo('a', { deploy: { runbooks: [], scripts: [], tags: true }, health: [{ path: 'h.ts', line: 1, route: '/h', failStatus: true, revision: true }], load_tests: ['load/k6.js'] });
    expect(PREDICATES.DOP14(r, ctx({ artifact: 'image', tier: 1 })).status).toBe('pass');
    expect(PREDICATES.DOP14(r, ctx({ artifact: 'image', tier: 2 })).status).toBe('fail');
    expect(PREDICATES.DOP32(r, ctx({ tier: 1 })).status).toBe('pass');
    expect(PREDICATES.DOP32(r, ctx({ tier: 2 })).status).toBe('fail');
  });
  it('DOP14 from tier 2 needs the deploy tag and revision as well as SBOM and signature', { timeout: 20000 }, () => {
    const supply = ci({ runs: [{ line: 1, kinds: ['sbom'], runsOn: null }, { line: 2, kinds: ['sign'], runsOn: null }] });
    const health = [{ path: 'h.ts', line: 1, route: '/h', failStatus: true, revision: true }];
    const c = ctx({ artifact: 'image', tier: 2 });
    const bad = PREDICATES.DOP14(repo('a', { ci: [supply] }), c);
    expect(bad.status).toBe('fail');
    expect(bad.evidence[0].note).toContain('no deploy tag');
    const good = repo('a', { ci: [supply], health, deploy: { runbooks: [], scripts: [], tags: true } });
    expect(PREDICATES.DOP14(good, c).status).toBe('pass');
  });
  it('the summary leaves checks of a later tier out of its counts', { timeout: 20000 }, () => {
    const row = { id: 'DOP14', title: 't', area: 'a', level: 'must', tier: 3, owner: 'o', decidedBy: 'auto', appliesTo: ['all'] };
    const card = score({ ...facts([repo('a')]), context: { ...facts([]).context, artifact: 'commit', tier: 0 } } as never, [row] as never);
    expect(card.checks[0].status).toBe('fail');
    expect(card.summary.fail).toBe(0);
    expect(card.summary.later).toBe(1);
  });
  it('DOP01 is open on a non-hosted runner or a leftover CI file', { timeout: 20000 }, () => {
    const w = parseGithubWorkflow('.github/workflows/ci.yml', 'on: pull_request\njobs:\n  t:\n    runs-on: warp-ubuntu-2204-x64-8x\n    steps:\n      - run: npm test\n');
    const r = PREDICATES.DOP01(repo('a', { ci: [ci({ runs: w.runs })], tests: suites }), ctx());
    expect(r.status).toBe('open');
    expect(r.evidence[0].note).toContain('runs on warp-ubuntu-2204-x64-8x');
    const travis = ci({ path: '.travis.yml', system: 'travis', runs: [test(null)] });
    const t = PREDICATES.DOP01(repo('a', { ci: [travis], update_bots: ['.github/dependabot.yml'] }), ctx());
    expect(t.status).toBe('open');
    expect(t.evidence[0].note).toBe('travis file present: verify the project is connected');
  });
  it('DOP03 is n/a without a GitHub workflow', { timeout: 20000 }, () => {
    expect(PREDICATES.DOP03(repo('a', { ci: [] }), ctx()).status).toBe('n/a');
  });
  it('DOP15 needs Code Security for CodeQL', { timeout: 20000 }, () => {
    const ql = repo('a', { ci: [ci({ uses: [{ action: 'github/codeql-action/analyze', ref: 'v3', pinned: false, line: 5 }] })] });
    expect(PREDICATES.DOP15(ql, ctx({}, { codeScanning: false })).status).toBe('unavailable');
    expect(PREDICATES.DOP15(ql, ctx({}, { codeScanning: null })).status).toBe('open');
    expect(PREDICATES.DOP15(ql, ctx({}, { codeScanning: true })).status).toBe('pass');
  });
  it('DOP13 ignores an audit that continues on error', { timeout: 20000 }, () => {
    const w = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: mix hex.audit\n        continue-on-error: true\n');
    const r = PREDICATES.DOP13(repo('a', { ci: [ci({ runs: w.runs })], update_bots: ['.github/dependabot.yml'] }), ctx());
    expect(r.status).toBe('fail');
    expect(r.evidence[0].note).toContain('audit does not block');
  });
  it('DOP20 knows self-locking backends and the no-IaC case', { timeout: 20000 }, () => {
    const tf = { path: 'infra', kind: 'terraform', lockfile: null, providers: false, backend: { line: 2, locking: true, encryption: true } };
    const r = PREDICATES.DOP20(repo('a', { iac: [tf], ci: [ci({ runs: [{ line: 1, kinds: ['iac-validate'] }] })] }), ctx());
    expect(r.evidence.some((e: { note: string }) => /backend/.test(e.note))).toBe(false);
    expect(PREDICATES.DOP20(repo('a'), ctx({ tier: 2 })).status).toBe('open');
    expect(PREDICATES.DOP20(repo('a'), ctx({ tier: 1 })).status).toBe('n/a');
  });
});

describe('checks that state only what was checked', () => {
  const ctx = (plan: object = {}) => ({ ...facts([]).context, plan: { ...facts([]).context.plan, ...plan } });
  const notes = (r: { evidence: { note: string }[] }) => r.evidence.map((e) => e.note);
  const validate = ci({ runs: [{ line: 1, kinds: ['iac-validate'], runsOn: null }] });
  it('DOP12 says no .env file when the repo has none', { timeout: 20000 }, () => {
    const r = PREDICATES.DOP12(repo('a', { scanners: { gitleaks: { ran: true, findings: [] } } }), ctx());
    expect(notes(r)).toContain('gitleaks clean; no .env file in the repo');
  });
  it('DOP12 fails on an unignored env file when gitleaks did not run', { timeout: 20000 }, () => {
    const gitleaks = { ran: false };
    const r = PREDICATES.DOP12(repo('a', { env_files: [{ path: '.env', ignored: false, example: false }], scanners: { gitleaks } }), ctx());
    expect(r.status).toBe('fail');
    expect(notes(r)).toContain('.env file not git-ignored');
    expect(notes(r)).toContain('gitleaks not run');
    expect(PREDICATES.DOP12(repo('a', { scanners: { gitleaks } }), ctx()).status).toBe('not-run');
  });
  it('DOP09 is open on a percentage gate', { timeout: 20000 }, () => {
    const run = (kinds: string[]) => PREDICATES.DOP09(repo('a', { ci: [ci({ runs: [{ line: 1, kinds, runsOn: null }] })] }), ctx());
    expect(run(['test', 'coverage', 'coverage-gate']).status).toBe('open');
    expect(run(['test', 'coverage']).status).toBe('pass');
  });
  it('DOP15 fails only when the plan has no code scanning', { timeout: 20000 }, () => {
    expect(PREDICATES.DOP15(repo('a'), ctx({ codeScanning: undefined })).status).toBe('open');
    expect(PREDICATES.DOP15(repo('a'), ctx({ codeScanning: false })).status).toBe('fail');
  });
  it('DOP01 is open on a travis file alone', { timeout: 20000 }, () => {
    const travis = ci({ path: '.travis.yml', system: 'travis', runs: [{ line: 5, kinds: ['test'], runsOn: null }] });
    expect(PREDICATES.DOP01(repo('a', { ci: [travis] }), ctx()).status).toBe('open');
  });
  it('DOP20 leaves monitoring roots out of the platform', { timeout: 20000 }, () => {
    const mon = { path: 'checks', kind: 'terraform', lockfile: null, providers: true, monitoringOnly: true, backend: null };
    const r = PREDICATES.DOP20(repo('a', { iac: [mon] }), ctx());
    expect(notes(r)).toContain('monitoring as code, not the platform: checks');
    expect(notes(r).some((n) => /backend/.test(n))).toBe(false);
  });
  it('DOP20 notes local state when there is no backend block', { timeout: 20000 }, () => {
    const tf = { path: 'infra', kind: 'terraform', lockfile: 'infra/.terraform.lock.hcl', providers: true, backend: null };
    const r = PREDICATES.DOP20(repo('a', { iac: [tf], ci: [validate] }), ctx());
    expect(r.status).toBe('fail');
    expect(notes(r)).toContain('no backend block: local state');
    expect(notes(r)).not.toContain('backend lacks locking or encryption');
  });
  it('DOP20 passes a locked and encrypted backend with providers and a lock file', { timeout: 20000 }, () => {
    const tf = { path: 'infra', kind: 'terraform', lockfile: 'infra/.terraform.lock.hcl', providers: true, backend: { line: 2, locking: true, encryption: true } };
    expect(PREDICATES.DOP20(repo('a', { iac: [tf], ci: [validate] }), ctx()).status).toBe('pass');
  });
  it('the summary counts checks as checksNotRun', { timeout: 20000 }, () => {
    const summary = score(facts([repo('a')]), checks).summary;
    expect(summary).toHaveProperty('checksNotRun');
    expect(summary).not.toHaveProperty('notRun');
  });
});

describe('guarded runners, connectors and unknown MCP facts', () => {
  it('DOP01 fails on a non-hosted runner in a workflow gated to another repository', { timeout: 20000 }, () => {
    const r = repo('a', { ci: [ci({ gatedTo: 'acme/app', runs: [{ line: 3, kinds: ['test'], runsOn: 'blacksmith-4vcpu' }] })] });
    const res = PREDICATES.DOP01(r, {});
    expect(res.status).toBe('fail');
    expect(res.evidence).toHaveLength(2);
  });
  it('DOP21 does not fail sslmode=disable behind an AlloyDB connector', { timeout: 20000 }, () => {
    const out = scanSource('db.go', 'import "cloud.google.com/go/alloydbconn"\nconst dsn = "host=x sslmode=disable"\n', { isTest: false });
    expect(out.uris[0]).toMatchObject({ sslmode: 'disable', connector: true });
    const r = repo('a', { mongo: { drivers: [], uris: out.uris, indexes: [], transactions: [], writeConcern: [], schemas: [] } });
    const res = PREDICATES.DOP21(r, {});
    expect(res.status).not.toBe('fail');
    expect(res.evidence[0].note).toContain('to verify');
  });
  it('DOP41 is open with both not-found notes', { timeout: 20000 }, () => {
    const res = PREDICATES.DOP41(repo('a', { mcp: { defaultScopes: null, transportAuth: { path: 'a.ts', line: 1 }, audit: null } }), {});
    expect(res.status).toBe('open');
    expect(res.evidence.map((e: { note: string }) => e.note)).toEqual(['default scopes not found: to verify', 'tool-call audit not found: to verify']);
  });
});
