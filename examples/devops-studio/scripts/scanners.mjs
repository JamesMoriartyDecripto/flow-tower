// Findings of installed scanners into facts.json. Only READS the target repos; a finding keeps
// path, line and kind, never a secret value, a match or a message text.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSarif } from './sarif.mjs';

const NOT_JSON = { ran: false, reason: 'output not JSON' };
const rel = (p, root) => (isAbsolute(p) ? relative(root, p) : p).replace(/\\/g, '/').replace(/^\.?\//, '');

// Runs one tool; exit codes in `ok` still carry a report on stdout.
function exec(cmd, args, cwd, ok) {
  try {
    return { out: execFileSync(cmd, args, { cwd, timeout: 600000, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (e) {
    if (e.code === 'ENOENT') return { skip: { ran: false, reason: 'not installed' } };
    // stderr is only inspected by callers, never stored in facts.
    if (ok.includes(e.status)) return { out: String(e.stdout ?? ''), err: String(e.stderr ?? ''), status: e.status };
    return { skip: { ran: false, reason: `${cmd} failed (exit ${e.status ?? e.code})` } };
  }
}

function json(text) {
  try { return { value: JSON.parse(text) }; } catch { return null; }
}

// Runs a command and maps its JSON output to findings.
function viaJson(cmd, args, repo, ok, map) {
  const r = exec(cmd, args, repo.root, ok);
  if (r.skip) return r.skip;
  const j = json(r.out);
  return j ? { ran: true, findings: map(j.value) } : NOT_JSON;
}

const SCANNERS = {
  gitleaks(repo) {
    const dir = mkdtempSync(join(tmpdir(), 'gitleaks-'));
    const report = join(dir, 'report.json');
    try {
      // gitleaks runs with cwd = the repo, so a relative config must be made absolute here.
      const config = process.env.GITLEAKS_CONFIG ? resolve(process.cwd(), process.env.GITLEAKS_CONFIG) : null;
      if (config && !existsSync(config)) return { ran: false, reason: `config not found: ${config}` };
      const args = [repo.commit ? 'git' : 'dir', repo.root, '--report-format', 'json', '--report-path', report, '--redact', '--no-banner', '--exit-code', '0', ...(config ? ['--config', config] : [])];
      try {
        execFileSync('gitleaks', args, { cwd: repo.root, timeout: 600000, encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] });
      } catch (e) {
        if (e.code === 'ENOENT') return { ran: false, reason: 'not installed' };
        return { ran: false, reason: `gitleaks failed (exit ${e.status ?? e.code})` };
      }
      // With --exit-code 0 a success always writes the report: a missing one is a failure, not a clean run.
      let text;
      try { text = readFileSync(report, 'utf8'); } catch { return { ran: false, reason: 'gitleaks failed (no report written)' }; }
      const j = json(text);
      // Whitelist the fields: the report also holds Secret and Match.
      // atHead: the path exists at the reviewed commit; the finding's own commit always has it.
      const atHead = (f) => {
        if (!repo.commit) return true;
        try {
          execFileSync('git', ['cat-file', '-e', `${repo.commit}:${f.File}`], { cwd: repo.root, stdio: 'ignore' });
          return true;
        } catch { return false; }
      };
      return j ? { ran: true, findings: (j.value ?? []).map((f) => ({ path: f.File, line: f.StartLine, rule: f.RuleID, commit: f.Commit, atHead: atHead(f) })) } : NOT_JSON;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
  // Exit 128 means "no package sources found": a clean run, not an error.
  osv(repo) {
    const r = exec('osv-scanner', ['scan', 'source', '-r', repo.root, '--format', 'json'], repo.root, [1, 128]);
    if (r.skip) return r.skip;
    // Only that message makes 128 a clean run; any other 128 is a failure.
    if (r.status === 128) {
      return /no package sources found/i.test(`${r.out}\n${r.err}`) ? { ran: true, findings: [] } : { ran: false, reason: 'osv-scanner failed (exit 128)' };
    }
    const j = json(r.out);
    if (!j) return NOT_JSON;
    return { ran: true, findings: (j.value.results ?? []).flatMap((res) => (res.packages ?? []).map((p) => ({
      path: rel(res.source?.path ?? '', repo.root), package: p.package?.name, version: p.package?.version, ecosystem: p.package?.ecosystem, ids: (p.vulnerabilities ?? []).map((x) => x.id),
    }))) };
  },
  hadolint(repo) {
    const findings = [];
    for (const d of repo.dockerfiles) {
      const r = viaJson('hadolint', ['--format', 'json', d.path], repo, [1], (v) => v.map((f) => ({ path: d.path, line: f.line, rule: f.code, level: f.level })));
      if (!r.ran) return r;
      findings.push(...r.findings);
    }
    return { ran: true, findings };
  },
  actionlint(repo) {
    const args = ['-format', '{{json .}}'];
    const map = (v) => (v ?? []).map((f) => ({ path: f.filepath, line: f.line, rule: f.kind }));
    const r = viaJson('actionlint', args, repo, [1], map);
    if (r.ran || !r.reason.includes('exit 3')) return r;
    // Exit 3 is a shellcheck that cannot run (a version-manager shim): lint without it.
    const again = viaJson('actionlint', [...args, '-shellcheck='], repo, [1], map);
    return again.ran ? { ...again, note: 'shellcheck did not run' } : r;
  },
  zizmor: (repo) => viaJson('zizmor', ['--offline', '--format=sarif', '.'], repo, [0, 10, 11, 12, 13, 14], (v) => parseSarif(v, repo.root)),
  semgrep: (repo) => viaJson('semgrep', ['scan', '--config', 'p/default', '--sarif', '--metrics', 'off', '.'], repo, [1], (v) => parseSarif(v, repo.root)),
  checkov: (repo) => viaJson('checkov', ['-d', '.', '-o', 'json', '--soft-fail', '--compact', '--quiet'], repo, [0, 1], (v) =>
    [v].flat().flatMap((rep) => (rep?.results?.failed_checks ?? []).map((c) => ({ path: String(c.file_path).replace(/^\//, ''), line: c.file_line_range?.[0], rule: c.check_id })))),
};

// Which scanners apply to a repo; the rest are recorded as not run.
const applies = (name, repo) => {
  if (name === 'actionlint' || name === 'zizmor') return repo.ci.some((c) => c.system === 'github') || 'no GitHub workflows';
  if (name === 'hadolint') return repo.dockerfiles.length > 0 || 'no Dockerfiles';
  if (name === 'checkov') return repo.iac.length > 0 || repo.dockerfiles.length > 0 || 'no IaC or Dockerfiles';
  return true;
};

export function runScanners(facts) {
  for (const repo of facts.repos) {
    repo.scanners = {};
    for (const [name, run] of Object.entries(SCANNERS)) {
      const ok = applies(name, repo);
      repo.scanners[name] = ok === true ? run(repo) : { ran: false, reason: ok };
    }
  }
  return facts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outAt = args.indexOf('--out');
  const input = args[0];
  if (!input || input.startsWith('--')) { console.error('usage: scanners.mjs <facts.json> [--out facts.json]'); process.exit(2); }
  const out = outAt >= 0 ? args[outAt + 1] : input;
  writeFileSync(out, JSON.stringify(runScanners(JSON.parse(readFileSync(input, 'utf8'))), null, 2) + '\n');
}
