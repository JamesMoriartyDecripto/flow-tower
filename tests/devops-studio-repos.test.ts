import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { buildScope } from '../examples/devops-studio/scripts/repos.mjs';

const SCRIPT = join(__dirname, '../examples/devops-studio/scripts/repos.mjs');

const api = (owner: string, name: string, archived = false) => ({
  full_name: `${owner}/${name}`, name, owner: { login: owner }, archived,
  created_at: '2024-01-01T00:00:00Z', pushed_at: '2025-01-01T00:00:00Z', default_branch: 'main',
});
const repos = [api('acme', 'api'), api('acme', 'web'), api('acme', 'old', true)];
const client = api('other', 'client');

function commit(path: string): void {
  mkdirSync(path, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: path });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x'], { cwd: path });
}

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'repos-'));
  commit(join(dir, 'api'));
  commit(join(dir, 'client'));
  writeFileSync(join(dir, 'exclude.json'), JSON.stringify({ 'acme/old': 'archived, not deployed' }));
  return dir;
}

const run = (...args: string[]) => spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' });

describe('buildScope', () => {
  it('computes statuses from disk', { timeout: 20000 }, () => {
    const dir = makeDir();
    const scope = buildScope(repos, dir, { related: [client], excludes: { 'acme/old': 'archived, not deployed' }, date: '2026-01-01' });
    const by = Object.fromEntries(scope.repos.map((r) => [r.name, r]));
    expect(by.api.status).toBe('cloned');
    expect(by.api.commit).toHaveLength(40);
    expect(by.client.status).toBe('cloned');
    expect(by.client.related).toBe(true);
    expect(by.old).toMatchObject({ status: 'excluded', reason: 'archived, not deployed' });
    expect(by.web.status).toBe('missing');
  });

  it('does not exclude with an empty reason', { timeout: 20000 }, () => {
    const scope = buildScope(repos, makeDir(), { excludes: { 'acme/web': '  ' }, date: '2026-01-01' });
    expect(scope.repos.find((r) => r.name === 'web')?.status).toBe('missing');
  });
});

describe('repos.mjs', () => {
  it('list writes scope.json and exits 0 despite missing', { timeout: 20000 }, () => {
    const dir = makeDir();
    const from = join(dir, 'api.json');
    writeFileSync(from, JSON.stringify([...repos, client]));
    const r = run('list', 'acme', '--run', dir, '--related', 'other/client', '--from', from);
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'scope.json'), 'utf8')).repos).toHaveLength(4);
  });

  it('check fails while a repo is missing, passes once cloned', { timeout: 20000 }, () => {
    const dir = makeDir();
    const from = join(dir, 'api.json');
    writeFileSync(from, JSON.stringify([...repos, client]));
    run('list', 'acme', '--run', dir, '--related', 'other/client', '--from', from);
    const bad = run('check', '--run', dir);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('missing');
    expect(bad.stdout).toContain('acme/web');
    commit(join(dir, 'web'));
    const ok = run('check', '--run', dir);
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('missing: 0');
  });
});
