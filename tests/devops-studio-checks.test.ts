import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseChecklist, score } from '../examples/devops-studio/scripts/checks.mjs';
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
  health: [], config: { hardcoded: [], envReads: [], bootCheck: null }, logging: { libs: [], requestId: null, redaction: null },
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

  it('combines repos', { timeout: 20000 }, () => {
    const bad = repo('bad', { manifests: [{ path: 'package.json', kind: 'npm', dependencies: 3, lockfile: null }] });
    const card = score(facts([bad, repo('good')]), checks);
    const c = get(card, 'DOP02');
    expect(c.status).toBe('fail');
    expect(c.perRepo).toEqual({ bad: 'fail', good: 'pass' });
    expect(c.evidence[0].repo).toBe('bad');
  });
});
