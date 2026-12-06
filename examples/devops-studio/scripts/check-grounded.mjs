#!/usr/bin/env node
// Verifies every citation in a report against the facts: code decides, never a model.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChecklist } from './checks.mjs';

const CHECKLIST = resolve(dirname(fileURLToPath(import.meta.url)), '../checklist.md');

const countLines = (text) => text.split('\n').length - (text.endsWith('\n') ? 1 : 0);

// One citation: repo/path, optional lines (a, a-b, a,b), optional @commit.
const CITE = /^([^/:@\s]+)\/([^:@\s]+?)(?::(\d+(?:[-,]\d+)*))?(?:@([0-9a-f]{7,40}))?$/;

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

const NOT_NODE = /^(?:(?:subgraph|end|classDef|class|style|linkStyle|direction|flowchart)\b|%%)/;
const NODE = /(?<![\w-])([A-Za-z_][\w-]*)\s*(?:\[\[|\[\(|\(\(|\(\[|\{\{|[[({])\s*(?:"[^"]*"|[^[\](){}"]*?)\s*[\])}]+(?::::([\w-]+))?/g;

/** Problems of the DevOps workflow section of a report: both diagrams must be flowcharts with a kind on every node. */
export function checkWorkflow(reportText) {
  const sec = /^## DevOps workflow[ \t]*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(reportText);
  if (!sec) return ['no DevOps workflow section'];
  const sub = (name) => {
    const m = new RegExp(`^### ${name}.*$([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, 'm').exec(sec[1]);
    return m ? m[1] : null;
  };
  const problems = [];
  for (const [label, name] of [['Today', 'Today'], ['Target', 'Target']]) {
    const text = sub(name);
    if (text === null) { problems.push(`no ${label} diagram`); continue; }
    const block = /^```mermaid[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/m.exec(text);
    if (!block) { problems.push(`${label}: no mermaid block`); continue; }
    const lines = block[1].split('\n');
    if (!lines.find((l) => l.trim())?.trim().startsWith('flowchart')) { problems.push(`${label}: not a flowchart`); continue; }
    let nodes = 0;
    for (const line of lines) {
      if (NOT_NODE.test(line.trim())) continue;
      for (const m of line.matchAll(NODE)) {
        nodes++;
        if (!m[2]) problems.push(`${label}: node ${m[1]} has no kind`);
        else if (!['auto', 'manual', 'missing'].includes(m[2])) problems.push(`${label}: node ${m[1]} has unknown kind ${m[2]}`);
        else if (label === 'Target' && m[2] === 'missing') problems.push(`Target: missing step ${m[1]}`);
      }
    }
    if (!nodes) problems.push(`${label}: no nodes`);
  }
  return problems;
}

export function checkGrounded(reportText, facts, scorecard, drafts, options = { requireQuotes: false }) {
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
      const m = CITE.exec(cite);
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
          // A drafted file wins over the repo file of the same name: the span most likely means the draft.
          const drafted = drafts ? facts.repos.find((r) => {
            const f = resolve(drafts, r.name, p[1]);
            return f.startsWith(resolve(drafts) + sep) && existsSync(f) && statSync(f).isFile();
          }) : undefined;
          const hits = facts.repos.filter((r) => !readCited(r, p[1], true).error);
          if (drafted) reason = `missing repo prefix: ${drafted.name}/${p[1]} (${hits.includes(drafted) ? 'changed' : 'new'})`;
          else if (hits.length === 1) reason = `missing repo prefix: ${hits[0].name}/${p[1]}`;
          // A line makes the span certainly a citation, so a typo or an ambiguous path must not escape.
          else if (p[2]) reason = hits.length ? `in several repos: add the prefix (${hits.map((r) => r.name).join(', ')})` : 'no repo has this file';
          // A wrong first segment on a real path is a bad prefix; paths no repo has stay ignored.
          if (!reason && p[1].includes('/')) {
            const [first, ...tail] = p[1].split('/');
            const rest = tail.join('/');
            const owners = facts.repos.filter((r) => !readCited(r, rest, true).error);
            if (owners.length === 1) reason = `unknown repo prefix "${first}": did you mean ${owners[0].name}/${rest}?`;
          }
        }
      }
    }
    verdicts.set(cite, reason);
    if (reason) missing.push({ cite, reason });
    return reason;
  };

  // The marker may sit inside the span or right after it; both mean a file the fix creates.
  // "(changed)" marks a draft that rewrites an existing file.
  // A quote span right after a citation belongs to it, so the scan never sees it as a citation.
  const scan = (text) => [...text.matchAll(/`([^`\n]+)`(?:( \((?:new|changed)\))| *quote *`([^`\n]+)`)?/g)].map((m) => {
    const inside = /^(.*\S) \((new|changed)\)$/.exec(m[1]);
    const kind = inside ? inside[2] : m[2]?.slice(2, -1);
    return { cite: inside ? inside[1] : m[1], isNew: kind === 'new', isChanged: kind === 'changed', quote: m[3] };
  });
  // The lead records fixed citations under Dropped; they are not claims of the report.
  const body = reportText.replace(/^#{2,3} Dropped\s*$[\s\S]*?(?=^#{2,3} |(?![\s\S]))/m, '');
  const proposed = [];
  const okMarked = new Set(); // new/changed cites that resolve, so they can ground a finding
  // A draft is a file: a folder of that name is not one.
  const hasDraft = (cite) => resolve(drafts, cite).startsWith(resolve(drafts) + sep) && existsSync(resolve(drafts, cite)) && statSync(resolve(drafts, cite)).isFile();
  const hasLine = (cite) => /:\d+(?:-\d+)?$/.test(cite);
  for (const cite of new Set(scan(body).filter((s) => s.isNew).map((s) => s.cite))) {
    const repo = repos.get(cite.split('/')[0]);
    if (hasLine(cite)) missing.push({ cite, reason: 'no line in a (new) or (changed) mark' });
    else if (!repo || !cite.includes('/')) missing.push({ cite, reason: 'unknown repo' });
    else if (!readCited(repo, cite.slice(cite.indexOf('/') + 1)).error) missing.push({ cite, reason: 'exists, not new' });
    else if (drafts && !hasDraft(cite)) missing.push({ cite, reason: 'no draft' });
    else { proposed.push(cite); if (drafts) okMarked.add(cite); }
  }
  for (const cite of new Set(scan(body).filter((s) => s.isChanged).map((s) => s.cite))) {
    const repo = repos.get(cite.split('/')[0]);
    if (hasLine(cite)) missing.push({ cite, reason: 'no line in a (new) or (changed) mark' });
    else if (!repo || !cite.includes('/')) missing.push({ cite, reason: 'unknown repo' });
    else if (readCited(repo, cite.slice(cite.indexOf('/') + 1), true).error) missing.push({ cite, reason: 'file not found' });
    else if (drafts && !hasDraft(cite)) missing.push({ cite, reason: 'no draft' });
    else if (drafts) okMarked.add(cite);
  }
  const spans = (text) => scan(text).filter((s) => !s.isNew && !s.isChanged).map((s) => s.cite);
  const citations = [...new Set(spans(body).filter((c) => judge(c) !== undefined))];

  // A quote proves the cited line says what the finding claims; a guessed line fails it.
  const squash = (s) => s.replace(/\s+/g, ' ').trim();
  const verifiedQuotes = new Set();
  const checkedQuotes = new Set();
  const fileLines = new Map();
  for (const s of scan(body)) {
    if (s.quote === undefined || s.isNew || s.isChanged || judge(s.cite) !== null || /^DOP\d\d$/.test(s.cite)) continue;
    const key = `${s.cite}\0${s.quote}`;
    if (checkedQuotes.has(key)) continue;
    checkedQuotes.add(key);
    const m = CITE.exec(s.cite);
    const quote = squash(s.quote);
    if (!m[3]) { missing.push({ cite: s.cite, reason: 'quote needs a line' }); continue; }
    if (quote.length < 12) { missing.push({ cite: s.cite, reason: 'quote too short' }); continue; }
    const repo = repos.get(m[1]);
    const fileKey = `${m[1]}\0${m[2]}\0${m[4] || repo.commit}`;
    if (!fileLines.has(fileKey)) fileLines.set(fileKey, readCited(m[4] ? { ...repo, commit: m[4] } : repo, m[2], true).text.split('\n'));
    const text = fileLines.get(fileKey);
    // Only the listed lines count: "2,4" is lines 2 and 4, not 2 to 4.
    const cited = squash(m[3].split(',').map((part) => {
      const [a, b = a] = part.split('-').map(Number);
      return text.slice(a - 1, b).join(' ');
    }).join(' '));
    if (cited.includes(quote)) verifiedQuotes.add(key);
    else missing.push({ cite: s.cite, reason: 'quote not on the cited lines' });
  }

  const uncited = [];
  const section = /^## Findings\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body);
  // Entries start at a bold check id; sub-bullets such as "- **Fix:**" stay inside the entry.
  // A finding with no check id opens with a bold "new".
  // A heading of level 3-6 with a check id or "new" opens an entry too (findings files); other headings are groups.
  // A bullet-less line starting with ** opens an entry too: the template's shape without the id.
  // A label line ("**Evidence:**" or "**Fix**:") belongs to the finding above it.
  const entries = (section ? section[1] : '').split(/^(?=(?:- )?\*\*(?:DOP|new)|\*\*(?![^*\n]*(?::\*\*|\*\*:))|#{1,6} )/m)
    .filter((e) => /^(?:- )?\*\*(?:DOP|new)/.test(e) || (e.startsWith('**') && !/^\*\*[^*\n]*(?::\*\*|\*\*:)/.test(e)) || /^#{3,6} .*(?:DOP\d\d|\bnew\b)/.test(e.split('\n')[0]));
  for (const entry of entries) {
    const ok = options.requireQuotes
      ? scan(entry).some((s) => s.quote !== undefined && verifiedQuotes.has(`${s.cite}\0${s.quote}`))
      : spans(entry).some((c) => !/^DOP\d\d$/.test(c) && judge(c) === null)
        || scan(entry).some((s) => (s.isNew || s.isChanged) && okMarked.has(s.cite));
    if (!ok) uncited.push(entry.split('\n')[0]);
  }
  // Experts' findings files have no workflow section; only a report is checked.
  const workflow = reportText.replace(/^\uFEFF/, '').trimStart().startsWith('# Going to production') ? checkWorkflow(reportText) : [];
  return { ok: !missing.length && !uncited.length && !workflow.length, citations, missing, uncited, proposed, workflow, quoted: verifiedQuotes.size };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
  const scoreFile = flag('--scorecard');
  const draftsDir = flag('--drafts');
  const json = args.includes('--json');
  const requireQuotes = args.includes('--quotes');
  const [reportFile, factsFile] = args.filter((a) => a !== '--json' && a !== '--quotes');
  if (!reportFile || !factsFile) {
    console.error('usage: check-grounded.mjs <report.md> <facts.json> [--scorecard scorecard.json] [--drafts dir] [--quotes] [--json]');
    process.exit(2);
  }
  const result = checkGrounded(
    readFileSync(reportFile, 'utf8'),
    JSON.parse(readFileSync(factsFile, 'utf8')),
    scoreFile ? JSON.parse(readFileSync(scoreFile, 'utf8')) : undefined,
    draftsDir ?? undefined,
    { requireQuotes },
  );
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const m of result.missing) console.log(`missing: ${m.cite} (${m.reason})`);
    for (const u of result.uncited) console.log(`uncited: ${u}`);
    for (const w of result.workflow) console.log(`workflow: ${w}`);
    console.log(`quoted: ${result.quoted}`);
    console.log(result.ok ? 'grounded' : 'NOT grounded');
  }
  process.exit(result.ok ? 0 : 1);
}
