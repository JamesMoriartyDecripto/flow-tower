import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { missing } from '../examples/devops-studio/scripts/ready.mjs';
import type { ManifestFact } from '../examples/devops-studio/scripts/facts.d.mts';

const script = join(__dirname, '../examples/devops-studio/scripts/ready.mjs');
const both = { osv: { ran: true, findings: [] }, gitleaks: { ran: true, findings: [] } };
const locked: ManifestFact = { path: 'api/package-lock.json', kind: 'npm', dependencies: 3, lockfile: 'package-lock.json' };
const bare: ManifestFact = { path: 'api/package.json', kind: 'npm', dependencies: 3, lockfile: null };
const repo = (scanners: unknown, manifests: ManifestFact[] = [locked]) => ({ name: 'api', scanners, manifests });

let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'ready-')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function factsFile(name: string, facts: unknown): string {
  const file = join(dir, `${name}.json`);
  writeFileSync(file, JSON.stringify(facts));
  return file;
}

describe('ready.mjs', () => {
  it('reports no gaps for complete facts', { timeout: 20000 }, () => {
    expect(missing({ plan: {}, repos: [repo(both)] })).toEqual([]);
  });

  it('reports a missing team plan', { timeout: 20000 }, () => {
    expect(missing({ repos: [repo(both)] })).toEqual(['no team plan: run plan.mjs']);
  });

  it('names an osv-scanner that did not run, with its reason', { timeout: 20000 }, () => {
    const scanners = { osv: { ran: false, reason: 'not installed' }, gitleaks: { ran: true, findings: [] } };
    expect(missing({ plan: {}, repos: [repo(scanners)] })).toEqual(['api: osv-scanner did not run (not installed)']);
  });

  it('skips osv-scanner when the repo has no lockfile', { timeout: 20000 }, () => {
    const scanners = { gitleaks: { ran: true, findings: [] } };
    expect(missing({ plan: {}, repos: [repo(scanners, [bare])] })).toEqual([]);
  });

  it('exits 1 on gaps and 0 with --allow', { timeout: 20000 }, () => {
    const file = factsFile('gaps', { repos: [repo(both)] });
    const strict = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
    expect(strict.status).toBe(1);
    expect(strict.stdout).toContain('no team plan: run plan.mjs');
    const allowed = spawnSync(process.execPath, [script, file, '--allow'], { encoding: 'utf8' });
    expect(allowed.status).toBe(0);
    expect(allowed.stdout).toContain('allowed: record these in "About this review"');
  });

  it('prints ready and exits 0 for complete facts', { timeout: 20000 }, () => {
    const r = spawnSync(process.execPath, [script, factsFile('ok', { plan: {}, repos: [repo(both)] })], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('ready');
  });

  it('exits 2 with the usage line when no file is given', { timeout: 20000 }, () => {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage: ready.mjs <facts.json> [--allow]');
  });

  // ready.mjs reads these keys; if scanners.mjs renames one, this fails instead of every repo showing as not run.
  it('reads only scanner keys that scanners.mjs stores results under', { timeout: 20000 }, () => {
    const source = readFileSync(join(__dirname, '../examples/devops-studio/scripts/scanners.mjs'), 'utf8');
    expect(source).toContain('  osv(repo) {');
    expect(source).toContain('  gitleaks(repo) {');
  });
});
