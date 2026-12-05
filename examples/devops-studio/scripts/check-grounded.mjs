#!/usr/bin/env node
// Verifies every citation in a report against the facts: code decides, never a model.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChecklist } from './checks.mjs';

const CHECKLIST = resolve(dirname(fileURLToPath(import.meta.url)), '../checklist.md');

const countLines = (text) => text.split('\n').length - (text.endsWith('\n') ? 1 : 0);

/** Text of the file, or { error } when it cannot be read inside the repo. */
function readCited(repo, path, withLines = false) {
  const rel = normalize(path);
  if (rel === '..' || rel.startsWith('../') || rel.startsWith('..\\') || rel.startsWith(sep) || /^[a-zA-Z]:/.test(rel)) return { error: 'outside the repo' };
  if (repo.commit) {
    const gitPath = rel.split(sep).join('/');
    try {
      const git = (args) => execFileSync('git', args, {
        cwd: repo.root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024,
      });
      // A symlink blob holds the link target, so its text is not the file's lines.
      // A trailing slash makes ls-tree list the children, so strip it and read only the entry itself.
      const bare = gitPath.replace(/\/+$/, '');
      const own = git(['ls-tree', repo.commit, '--', bare]).split('\n').find((l) => l.split('\t')[1] === bare);
      if (own?.startsWith('120000')) return { error: 'symlink' };
      const type = git(['cat-file', '-t', `${repo.commit}:${bare}`]).trim();
      if (type !== 'blob') return withLines || type !== 'tree' ? { error: 'not a file' } : { text: '' };
      // The commit, not the working tree: later edits must not make a citation resolve.
      const text = git(['show', `${repo.commit}:${bare}`]);
      return { text };
    } catch {
      return { error: 'file not found' };
    }
  }
  try {
    const root = realpathSync(repo.root);
    const real = realpathSync(resolve(root, rel));
    if (!real.startsWith(root + sep)) return { error: 'outside the repo' };
    if (!withLines && statSync(real).isDirectory()) return { text: '' };
    return { text: readFileSync(real, 'utf8') };
  } catch {
    return { error: 'file not found' };
  }
}

function hasCommit(root, commit) {
  try {
    execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Reason the citation fails, or null when it resolves. */
function pathProblem(repo, path, lines) {
  const read = readCited(repo, path, lines.length > 0);
  if (read.error) return read.error;
  if (lines.length && Math.max(...lines) > countLines(read.text)) return 'line beyond end of file';
  return null;
}

export function checkGrounded(reportText, facts, scorecard, drafts) {
  const repos = new Map(facts.repos.map((r) => [r.name, r]));
  const known = scorecard
    ? new Set(scorecard.checks.map((c) => c.id))
    : new Set(parseChecklist(readFileSync(CHECKLIST, 'utf8')).map((c) => c.id));
  const verdicts = new Map(); // cite -> reason | null, so each is checked once
  const missing = [];

  // Returns undefined for spans that are not citations, null when it resolves.
  const judge = (cite) => {
    if (verdicts.has(cite)) return verdicts.get(cite);
    let reason;
    if (/^DOP\d\d$/.test(cite)) {
      reason = known.has(cite) ? null : 'unknown check';
    } else {
      const m = /^([^/:@\s]+)\/([^:@\s]+?)(?::(\d+(?:[-,]\d+)*))?(?:@([0-9a-f]{7,40}))?$/.exec(cite);
      const repo = m && repos.get(m[1]);
      if (m && repo) {
        // A range "a-b" must run forward; line numbers start at 1.
        const badLine = !!m[3] && m[3].split(',').some((part) => { const [a, b = a] = part.split('-').map(Number); return a < 1 || b < 1 || a > b; });
        if (/[{*]/.test(m[2])) reason = 'one path per citation';
        else if (badLine || (m[2].endsWith('/') && m[3])) reason = 'bad line';
        else if (m[4] && !hasCommit(repo.root, m[4])) reason = 'unknown commit';
        else {
          const at = m[4] ? { ...repo, commit: m[4] } : repo;
          reason = pathProblem(at, m[2], (m[3] ?? '').split(/[-,]/).filter(Boolean).map(Number));
        }
      } else {
        // An unprefixed path that is a file in exactly one repo is a citation missing its prefix;
        // anything else may be a command or a generic name, so it stays ignored.
        const p = /^([^:@\s]+?)(?::(\d+(?:[-,]\d+)*))?$/.exec(cite);
        if (p && /[/.]/.test(p[1])) {
          const hits = facts.repos.filter((r) => !readCited(r, p[1], true).error);
          if (hits.length === 1) reason = `missing repo prefix: ${hits[0].name}/${p[1]}`;
        }
      }
    }
    verdicts.set(cite, reason);
    if (reason) missing.push({ cite, reason });
    return reason;
  };

  // The marker may sit inside the span or right after it; both mean a file the fix creates.
  const scan = (text) => [...text.matchAll(/`([^`\n]+)`( \(new\))?/g)].map((m) => {
    const inside = /^(.*\S) \(new\)$/.exec(m[1]);
    return { cite: inside ? inside[1] : m[1], isNew: !!(inside || m[2]) };
  });
  const proposed = [];
  for (const cite of new Set(scan(reportText).filter((s) => s.isNew).map((s) => s.cite))) {
    const repo = repos.get(cite.split('/')[0]);
    if (!repo || !cite.includes('/')) missing.push({ cite, reason: 'unknown repo' });
    else if (!readCited(repo, cite.slice(cite.indexOf('/') + 1)).error) missing.push({ cite, reason: 'exists, not new' });
    else if (drafts && !(resolve(drafts, cite).startsWith(resolve(drafts) + sep) && existsSync(resolve(drafts, cite)))) missing.push({ cite, reason: 'no draft' });
    else proposed.push(cite);
  }
  const spans = (text) => scan(text).filter((s) => !s.isNew).map((s) => s.cite);
  const citations = [...new Set(spans(reportText).filter((c) => judge(c) !== undefined))];

  const uncited = [];
  const section = /^## Findings\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(reportText);
  // Entries start at a bold check id; sub-bullets such as "- **Fix:**" stay inside the entry.
  // A finding with no check id opens with a bold "new".
  const entries = (section ? section[1] : '').split(/^(?=(?:- )?\*\*(?:DOP|new)|#{1,6} )/m).filter((e) => /^(?:- )?\*\*(?:DOP|new)/.test(e));
  for (const entry of entries) {
    const ok = spans(entry).some((c) => !/^DOP\d\d$/.test(c) && judge(c) === null);
    if (!ok) uncited.push(entry.split('\n')[0]);
  }
  return { ok: !missing.length && !uncited.length, citations, missing, uncited, proposed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
  const scoreFile = flag('--scorecard');
  const draftsDir = flag('--drafts');
  const json = args.includes('--json');
  const [reportFile, factsFile] = args.filter((a) => a !== '--json');
  if (!reportFile || !factsFile) {
    console.error('usage: check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--drafts dir] [--json]');
    process.exit(2);
  }
  const result = checkGrounded(
    readFileSync(reportFile, 'utf8'),
    JSON.parse(readFileSync(factsFile, 'utf8')),
    scoreFile ? JSON.parse(readFileSync(scoreFile, 'utf8')) : undefined,
    draftsDir ?? undefined,
  );
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const m of result.missing) console.log(`missing: ${m.cite} (${m.reason})`);
    for (const u of result.uncited) console.log(`uncited: ${u}`);
    console.log(result.ok ? 'grounded' : 'NOT grounded');
  }
  process.exit(result.ok ? 0 : 1);
}
