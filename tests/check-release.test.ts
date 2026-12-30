import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { releaseProblems } from '../scripts/check-release.js';

const GOOD = {
  tag: 'v1.2.0',
  version: '1.2.0',
  lockVersion: '1.2.0',
  changelog: '## [Unreleased]\n\n## [1.2.0] - 2026-01-05\n\n## [1.1.0] - 2025-12-01\n',
  published: ['1.0.0', '1.1.0'],
};

describe('releaseProblems (#11)', () => {
  it('accepts a tag that is v plus the version, a matching lock, a dated section and a version not yet on npm', () => {
    expect(releaseProblems(GOOD)).toEqual([]);
  });

  it('refuses a tag that is not v plus the package version', () => {
    expect(releaseProblems({ ...GOOD, tag: '1.2.0' })).toEqual(['tag 1.2.0 is not v1.2.0 (package.json)']);
  });

  it('refuses a package-lock.json at another version', () => {
    expect(releaseProblems({ ...GOOD, lockVersion: '1.1.0' })).toEqual([
      'package-lock.json says 1.1.0, package.json says 1.2.0',
    ]);
  });

  it('refuses a version with no dated CHANGELOG.md section', () => {
    const undated = '## [1.2.0]\n\n## [1.1.0] - 2025-12-01\n';
    expect(releaseProblems({ ...GOOD, changelog: undated })).toEqual([
      'CHANGELOG.md has no dated section "## [1.2.0] - YYYY-MM-DD"',
    ]);
    expect(releaseProblems({ ...GOOD, changelog: '## [1.2.0] - unreleased\n' })).toHaveLength(1);
  });

  it('refuses a version already on npm', () => {
    expect(releaseProblems({ ...GOOD, published: ['1.1.0', '1.2.0'] })).toEqual(['1.2.0 is already on npm']);
  });

  it('names both problems when the changelog and npm both refuse the version', () => {
    expect(releaseProblems({ ...GOOD, changelog: '## [Unreleased]\n', published: ['1.2.0'] })).toEqual([
      'CHANGELOG.md has no dated section "## [1.2.0] - YYYY-MM-DD"',
      '1.2.0 is already on npm',
    ]);
  });
});

describe('npm.yml (#11)', () => {
  const text = readFileSync(new URL('../.github/workflows/npm.yml', import.meta.url), 'utf8');
  const workflow = parse(text);
  const build = workflow.jobs.build;
  const publish = workflow.jobs.publish;
  const jobs = [build, publish];
  const runs = jobs.flatMap((job) => job.steps.map((s: { run?: string }) => s.run ?? ''));
  const uses = jobs.flatMap((job) => job.steps.map((s: { uses?: string }) => s.uses).filter(Boolean));

  it('names no secret', () => {
    expect(text).not.toContain('secrets.');
  });

  it('grants only contents: read to the workflow', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  it('gives id-token: write to publish alone, and publish no permission but that', () => {
    expect(publish.permissions).toEqual({ 'id-token': 'write' });
    expect(build.permissions).toBeUndefined();
  });

  it('publishes with npm stage from the built tarball, never npm publish', () => {
    expect(runs).toContain('npm stage publish ./package/*.tgz --access public --ignore-scripts');
    expect(runs.some((r: string) => /\bnpm publish\b/.test(r))).toBe(false);
  });

  it('runs no checkout, npm ci or repository script in publish', () => {
    const uses = publish.steps.map((s: { uses?: string }) => s.uses ?? '');
    expect(uses.some((u: string) => u.startsWith('actions/checkout'))).toBe(false);
    const runs = publish.steps.map((s: { run?: string }) => s.run ?? '');
    expect(runs.some((r: string) => r.includes('npm ci') || r.includes('node scripts'))).toBe(false);
  });

  it('installs with --ignore-scripts so a dependency install script cannot change the packed files', () => {
    expect(runs).toContain('npm ci --ignore-scripts');
  });

  it('checks that the tagged commit is on main before it builds', () => {
    const run = build.steps.map((s: { run?: string }) => s.run ?? '');
    expect(run).toContain('git merge-base --is-ancestor HEAD origin/main');
  });

  it('keeps every ${{ }} out of a run line', () => {
    expect(runs.some((r: string) => r.includes('${{'))).toBe(false);
  });

  it('pins every action to a 40-character commit', () => {
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/);
  });

  it('skips a prerelease in build', () => {
    expect(build.if).toContain('prerelease == false');
  });
});
