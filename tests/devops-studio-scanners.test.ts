import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, chmodSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PREDICATES } from '../examples/devops-studio/scripts/checks-rules.mjs';

const SCRIPT = 'examples/devops-studio/scripts/scanners.mjs';
const sarif = (rule: string) => JSON.stringify({ runs: [{ results: [{ ruleId: rule, level: 'warning', message: { text: 'MESSAGE-TEXT' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'file:///r/.github/workflows/ci.yml' }, region: { startLine: 7, snippet: { text: 'SNIPPET' } } } }] }] }] });
const check = (n: number) => ({ file_path: `/main.tf`, file_line_range: [n, n + 1], check_id: `CKV_${n}` });

const reports: Record<string, unknown> = {
  osv: JSON.stringify({ results: [{ source: { path: 'package-lock.json' }, packages: [{ package: { name: 'lodash', version: '1.0.0', ecosystem: 'npm' }, vulnerabilities: [{ id: 'GHSA-1' }] }] }] }),
  hadolint: JSON.stringify([{ line: 3, code: 'DL3002', level: 'error', message: 'MESSAGE-TEXT' }]),
  actionlint: JSON.stringify([{ filepath: '.github/workflows/ci.yml', line: 4, kind: 'syntax', message: 'MESSAGE-TEXT' }]),
  zizmor: sarif('unpinned-uses'),
  semgrep: sarif('rule.x'),
  checkov: JSON.stringify([{ results: { failed_checks: [check(1)] } }, { results: { failed_checks: [check(5)] } }]),
};
const gitleaksReport = JSON.stringify([{ File: 'a.env', StartLine: 2, Line: 'LINE-VALUE', RuleID: 'aws-key', Commit: 'abc', Secret: 'SECRET-VALUE', Match: 'MATCH-VALUE' }]);

function setup() {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'scanners-')));
  const bin = join(tmp, 'bin');
  mkdirSync(bin);
  const fake = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/usr/bin/env node\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  fake('gitleaks', `const a=process.argv; require('node:fs').writeFileSync(a[a.indexOf('--report-path')+1], ${JSON.stringify(gitleaksReport)});`);
  const tools: Record<string, string> = { osv: 'osv-scanner', hadolint: 'hadolint', actionlint: 'actionlint', zizmor: 'zizmor', semgrep: 'semgrep', checkov: 'checkov' };
  for (const [k, exe] of Object.entries(tools)) fake(exe, `process.stdout.write(${JSON.stringify(reports[k])});`);
  const repo = { name: 'r', root: tmp, commit: 'abc', ci: [{ system: 'github', path: '.github/workflows/ci.yml', uses: [], runs: [] }], dockerfiles: [{ path: 'Dockerfile' }], iac: [], env_files: [], scanners: {} };
  const facts = join(tmp, 'facts.json');
  writeFileSync(facts, JSON.stringify({ version: 2, repos: [repo] }));
  return { tmp, bin, facts };
}

function run(dir: string, facts: string) {
  const r = spawnSync(process.execPath, [SCRIPT, facts], { env: { PATH: `${dir}:${dirname(process.execPath)}` }, encoding: 'utf8' });
  return { status: r.status, text: readFileSync(facts, 'utf8') };
}

describe('devops-studio scanners', () => {
  it('parses findings, drops secrets and message text, and feeds the predicates', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    const { status, text } = run(bin, facts);
    expect(status).toBe(0);
    for (const bad of ['SECRET-VALUE', 'MATCH-VALUE', 'LINE-VALUE', 'MESSAGE-TEXT', 'SNIPPET']) expect(text).not.toContain(bad);
    const repo = JSON.parse(text).repos[0];
    const s = repo.scanners;
    expect(s.gitleaks).toEqual({ ran: true, findings: [{ path: 'a.env', line: 2, rule: 'aws-key', commit: 'abc', atHead: false }] });
    expect(s.osv.findings[0]).toEqual({ path: 'package-lock.json', package: 'lodash', version: '1.0.0', ecosystem: 'npm', ids: ['GHSA-1'] });
    expect(s.hadolint.findings[0]).toEqual({ path: 'Dockerfile', line: 3, rule: 'DL3002', level: 'error' });
    expect(s.actionlint.findings[0]).toEqual({ path: '.github/workflows/ci.yml', line: 4, rule: 'syntax' });
    expect(s.zizmor.findings[0]).toMatchObject({ line: 7, rule: 'unpinned-uses', level: 'warning' });
    expect(s.semgrep.findings[0].rule).toBe('rule.x');
    expect(s.checkov.findings).toEqual([{ path: 'main.tf', line: 1, rule: 'CKV_1' }, { path: 'main.tf', line: 5, rule: 'CKV_5' }]);
    expect(PREDICATES.DOP12(repo, {}).status).toBe('fail');
    expect(PREDICATES.DOP03(repo, {}).status).toBe('fail');
  });

  it('records every scanner as not installed with an empty bin dir', { timeout: 20000 }, () => {
    const { tmp, facts } = setup();
    const empty = join(tmp, 'empty');
    mkdirSync(empty);
    const { status, text } = run(empty, facts);
    expect(status).toBe(0);
    const s = JSON.parse(text).repos[0].scanners;
    expect(Object.keys(s)).toHaveLength(7);
    for (const v of Object.values(s)) expect(v).toEqual({ ran: false, reason: 'not installed' });
  });

  it('records osv exit 128 (no package sources) as a clean run', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    writeFileSync(join(bin, 'osv-scanner'), '#!/usr/bin/env node\nconsole.error("No package sources found");process.exit(128);\n');
    const { text } = run(bin, facts);
    expect(JSON.parse(text).repos[0].scanners.osv).toEqual({ ran: true, findings: [] });
  });

  it('records osv exit 128 with other text as not run', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    writeFileSync(join(bin, 'osv-scanner'), '#!/usr/bin/env node\nconsole.error("other");process.exit(128);\n');
    expect(JSON.parse(run(bin, facts).text).repos[0].scanners.osv).toEqual({ ran: false, reason: 'osv-scanner failed (exit 128)' });
  });

  it('never stores scanner stderr in the reason', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    writeFileSync(join(bin, 'gitleaks'), '#!/usr/bin/env node\nconsole.error("SECRET_TEXT");process.exit(1);\n');
    const { text } = run(bin, facts);
    expect(text).not.toContain('SECRET_TEXT');
    expect(text).toContain('gitleaks failed (exit 1)');
  });

  const runEnv = (bin: string, facts: string, cwd: string, extra: Record<string, string>) => {
    spawnSync(process.execPath, [join(process.cwd(), SCRIPT), facts], { cwd, env: { PATH: `${bin}:${dirname(process.execPath)}`, ...extra }, encoding: 'utf8' });
    return JSON.parse(readFileSync(facts, 'utf8')).repos[0].scanners.gitleaks;
  };

  it('records a failing gitleaks as not run, never as clean', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    writeFileSync(join(bin, 'gitleaks'), '#!/usr/bin/env node\nconsole.error("boom\\nmore");process.exit(1);\n');
    expect(run(bin, facts).text).toContain('"reason": "gitleaks failed (exit 1)"');
  });

  it('passes a relative GITLEAKS_CONFIG to gitleaks as an absolute path', { timeout: 20000 }, () => {
    const { tmp, bin, facts } = setup();
    const argv = join(tmp, 'argv.json');
    writeFileSync(join(tmp, 'g.toml'), '');
    writeFileSync(join(bin, 'gitleaks'), `#!/usr/bin/env node\nconst a=process.argv;require('node:fs').writeFileSync(${JSON.stringify(argv)},JSON.stringify(a));require('node:fs').writeFileSync(a[a.indexOf('--report-path')+1],'[]');\n`);
    expect(runEnv(bin, facts, tmp, { GITLEAKS_CONFIG: 'g.toml' }).ran).toBe(true);
    const a = JSON.parse(readFileSync(argv, 'utf8')) as string[];
    expect(a[a.indexOf('--config') + 1]).toBe(join(tmp, 'g.toml'));
  });

  it('reruns actionlint without shellcheck after exit 3', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    writeFileSync(join(bin, 'actionlint'), '#!/usr/bin/env node\nif(!process.argv.includes("-shellcheck=")){process.exit(3);}process.stdout.write("[]");\n');
    expect(JSON.parse(run(bin, facts).text).repos[0].scanners.actionlint).toEqual({ ran: true, findings: [], note: 'shellcheck did not run' });
  });

  it('records a missing GITLEAKS_CONFIG as not run', { timeout: 20000 }, () => {
    const { tmp, bin, facts } = setup();
    const r = runEnv(bin, facts, tmp, { GITLEAKS_CONFIG: 'nope.toml' });
    expect(r).toEqual({ ran: false, reason: `config not found: ${join(tmp, 'nope.toml')}` });
  });

  it('records hadolint as not run when the repo has no Dockerfiles', { timeout: 20000 }, () => {
    const { bin, facts } = setup();
    const facts2 = JSON.parse(readFileSync(facts, 'utf8'));
    facts2.repos[0].dockerfiles = [];
    writeFileSync(facts, JSON.stringify(facts2));
    expect(JSON.parse(run(bin, facts).text).repos[0].scanners.hadolint).toEqual({ ran: false, reason: 'no Dockerfiles' });
  });
});
