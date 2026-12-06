import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planFor } from '../examples/devops-studio/scripts/plan.mjs';

const script = join(__dirname, '../examples/devops-studio/scripts/plan.mjs');
const issue = { number: 3, title: 'Add CI', body: 'private', labels: [{ name: 'ci' }], milestone: { title: 'CI/CD' }, updated_at: '2026-01-01' };
const prShaped = { number: 4, title: 'A PR', pull_request: {}, labels: [] };
const milestone = { number: 1, title: 'CI/CD', state: 'open', due_on: '2026-06-01', open_issues: 2, closed_issues: 1 };
const pull = { number: 9, title: 'WIP', draft: true, updated_at: '2026-01-02' };

let dir: string;
let fixtures: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'plan-'));
  fixtures = join(dir, 'fx');
  mkdirSync(join(dir, 'api', 'docs'), { recursive: true });
  mkdirSync(fixtures);
  writeFileSync(join(dir, 'api', 'ROADMAP.md'), '# r');
  writeFileSync(join(dir, 'api', 'docs', 'roadmap-2027.md'), '# r');
  writeFileSync(join(dir, 'scope.json'), JSON.stringify({ repos: [
    { name: 'api', fullName: 'o/api', status: 'cloned' },
    { name: 'old', fullName: 'o/old', status: 'excluded' },
  ] }));
  writeFileSync(join(fixtures, 'api.issues.json'), JSON.stringify([issue, prShaped]));
  writeFileSync(join(fixtures, 'api.milestones.json'), JSON.stringify([milestone]));
  writeFileSync(join(fixtures, 'api.pulls.json'), JSON.stringify([pull]));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('plan.mjs', () => {
  it('planFor keeps issues without PRs and bodies', { timeout: 20000 }, () => {
    const e = planFor('api', { issues: [issue, prShaped], milestones: [milestone], pulls: [pull] }, []);
    expect(e.issues).toHaveLength(1);
    expect(e.issues[0].labels).toEqual(['ci']);
    expect(e.issues[0].milestone).toBe('CI/CD');
    expect(e.issues[0]).not.toHaveProperty('body');
    expect(e.milestones[0]).toMatchObject({ dueOn: '2026-06-01', open: 2, closed: 1 });
  });

  it('writes plan into facts.json and keeps the rest', { timeout: 20000 }, () => {
    writeFileSync(join(dir, 'facts.json'), JSON.stringify({ repos: [] }));
    const r = spawnSync('node', [script, '--run', dir, '--from', fixtures], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    const facts = JSON.parse(readFileSync(join(dir, 'facts.json'), 'utf8'));
    expect(facts.repos).toEqual([]);
    expect(Object.keys(facts.plan.repos)).toEqual(['api']);
    const api = facts.plan.repos.api;
    expect([api.issues.length, api.milestones.length, api.pulls.length]).toEqual([1, 1, 1]);
    expect(api.roadmaps.sort()).toEqual(['ROADMAP.md', 'docs/roadmap-2027.md']);
  });

  it('exits 1 with usage when --from has no value', { timeout: 20000 }, () => {
    const r = spawnSync('node', [script, '--run', dir, '--from'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('usage: plan.mjs --run <dir>');
  });

  it('skips a repo whose name is unsafe', { timeout: 20000 }, () => {
    const unsafe = mkdtempSync(join(tmpdir(), 'plan-unsafe-'));
    writeFileSync(join(unsafe, 'facts.json'), JSON.stringify({ repos: [] }));
    writeFileSync(join(unsafe, 'scope.json'), JSON.stringify({ repos: [{ name: '../x', fullName: 'o/x', status: 'cloned' }] }));
    const r = spawnSync('node', [script, '--run', unsafe, '--from', fixtures], { encoding: 'utf8' });
    const facts = JSON.parse(readFileSync(join(unsafe, 'facts.json'), 'utf8'));
    rmSync(unsafe, { recursive: true, force: true });
    expect(r.status).toBe(0);
    expect(facts.plan.repos).not.toHaveProperty('../x');
  });

  it('exits 2 without facts.json', { timeout: 20000 }, () => {
    const empty = mkdtempSync(join(tmpdir(), 'plan-empty-'));
    const r = spawnSync('node', [script, '--run', empty, '--from', fixtures], { encoding: 'utf8' });
    rmSync(empty, { recursive: true, force: true });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('run inventory.mjs first');
  });
});
