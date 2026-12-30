// The merge gate's rules (#299): before a merge, the lead checks CI, the reviews and the findings. This file holds
// the rules as pure functions, so the same facts always give the same answer. The gate never merges or approves
// anything, and it uses no model: a finding counts only when its quote is really in the file.
// The command line at the bottom gathers the facts (git, gh, file reads) and passes them to those functions.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { argv, exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { issueOf, projectOf } from './ledger.mjs';
import { realRelIfAllowed, relPosix } from './guard.mjs';
import { openTrace, towerName } from './trace.mjs';

// A run's output is a header line, the model's answer and a footer starting with "--- ". The JSON is cut out between
// the first '{' and the last '}', so a ```json fence or a prefix line does not break the parse.
export function parseVerdict(text) {
  const s = String(text ?? '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end < start) throw new Error('no JSON verdict found');
  let raw;
  try { raw = JSON.parse(s.slice(start, end + 1)); } catch { throw new Error('no JSON verdict found'); }
  if (raw?.verdict !== 'approve' && raw?.verdict !== 'changes') throw new Error('verdict must be approve or changes');
  return { verdict: raw.verdict, findings: Array.isArray(raw.findings) ? raw.findings : [] };
}

// Model-derived text is printed into the gate's output, so it must not carry control characters: a newline or an
// ANSI escape in a file name could otherwise forge a READY line. Every control character becomes one space.
export function clean(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200);
}

// The sha of the pull request head the run reviewed. run.mjs prints its header first: line 1 "mode: ", then line 2
// "reviewed: <sha>" when the task was packed. Only that header counts. The model's answer follows it, so a "reviewed:"
// line the model prints there must not be trusted, and the sha is read from line 2 only. A run without that header
// (a tool-loop review) gives null, and the gate refuses it: a file's age or mtime proves nothing about what it read.
export function reviewedCommit(text) {
  const lines = String(text ?? '').split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  if (!lines[0]?.startsWith('mode: ')) return null;
  const m = lines[1]?.match(/^reviewed: ([0-9a-f]{40})$/);
  return m ? m[1] : null;
}

// The KB that pack.mjs cut from the task, from the header line run.mjs prints third (after mode and reviewed). A pass
// that saw a cut diff is still READY by the rules; the note tells the lead to review the cut part. Zero when absent.
export function trimmedKb(text) {
  const lines = String(text ?? '').split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  if (!lines[0]?.startsWith('mode: ')) return 0;
  const m = lines[2]?.match(/^trimmed: (\d+) KB$/);
  return m ? Number(m[1]) : 0;
}

// Whitespace is collapsed on both sides, so a quote that differs only in spacing still matches the file.
const norm = (s) => s.trim().replace(/\s+/g, ' ');

// A model often cites a line or two off, so the quote may sit within 3 lines of the cited one.
const WINDOW = 3;

// A short quote such as `}` or `const` matches almost any window, so it proves nothing: the quote must be long enough
// and carry a letter or digit to count as evidence.
export const MIN_QUOTE = 8;

// readFile(path) gives the file's text, or null when it is missing or not allowed. The check is not trusted to
// the model: a finding whose quote is not near its line is reported as unverified, with the reason.
export function checkFinding(finding, readFile) {
  const fail = (reason) => ({ ...finding, status: 'unverified', reason });
  const m = typeof finding?.file === 'string' ? finding.file.match(/^(.+):(\d+)(?:-\d+)?$/) : null;
  if (!m) return fail('bad file:line');
  const quote = typeof finding.quote === 'string' ? norm(finding.quote) : '';
  if (!quote) return fail('no quote');
  const text = readFile(m[1]);
  if (text === null || text === undefined) return fail('file not found');
  // Models often copy the diff marker of a + or - line, so one leading marker may be dropped before the check. The
  // length test uses the text without that marker, so "+ x = 1" is measured as "x = 1".
  const bare = /^[+-]/.test(quote) ? norm(quote.slice(1)) : '';
  const core = bare || quote;
  if (core.length < MIN_QUOTE || !/[A-Za-z0-9]/.test(core)) return fail('quote too short to verify');
  const lines = String(text).split('\n');
  const line = Number(m[2]);
  const from = Math.max(1, line - WINDOW);
  const to = Math.min(lines.length, line + WINDOW);
  const around = norm(lines.slice(from - 1, to).join(' '));
  if (!around.includes(quote) && !(bare && around.includes(bare))) return fail('quote not at that line');
  return { ...finding, status: 'verified' };
}

const ROLES = ['reviewer', 'security'];
const PASSING = ['pass', 'skipping'];
const BLOCKING_SEVERITY = ['critical', 'high'];
const KNOWN_SEVERITY = ['critical', 'high', 'medium', 'low'];
// A finding with a missing or unknown severity is a malformed answer, so it blocks: reading it as a harmless note
// would let a pass hide a real problem behind a bad field.
const blocks = (severity) => BLOCKING_SEVERITY.includes(severity) || !KNOWN_SEVERITY.includes(severity);

export const PERSON_HEADING = 'For a person before the merge:';

export function untickedForPerson(body) {
  const lines = String(body ?? '').split('\n').map((l) => l.replace(/\r$/, ''));
  let count = 0;
  lines.forEach((line, start) => {
    if (line !== PERSON_HEADING) return;
    for (const line of lines.slice(start + 1)) {
      if (line.trim() === '') continue;
      if (!line.startsWith('- [')) break;
      if (line.startsWith('- [ ]')) count++;
    }
  });
  return count;
}

// Returns the list of reasons the PR is not ready; it is ready only when that list is empty. Unverified findings below
// high are not reasons: they are listed for the lead to check by hand, since a wrong quote should not block a good
// change. Unverified critical and high findings do block: failing closed on the findings that matter means a real one
// cannot pass just because its quote sits too far from its line. A hallucinated one goes away on a rerun.
// A changes verdict without a critical or high finding breaks the pack's rule, so it is refused like an unknown severity (#449).
export function readiness(facts) {
  const reasons = [];
  const checks = Array.isArray(facts?.checks) ? facts.checks : [];
  if (checks.length === 0) reasons.push('no CI checks reported');
  for (const c of checks) {
    // Check names and buckets come from gh, so they are cleaned like any other printed text.
    if (!PASSING.includes(c.bucket)) reasons.push(`CI ${clean(c.name)}: ${clean(c.bucket)}`);
  }
  const pr = facts.pr ?? {};
  if (pr.isDraft) reasons.push('the pull request is a draft');
  if (pr.mergeable !== 'MERGEABLE') reasons.push(`not mergeable: ${pr.mergeable}`);
  if (facts.localHead !== pr.headRefOid) reasons.push('the worktree is not at the pull request head');
  // Cited files are read from the working copy, so uncommitted edits could hide a finding's line or fake a quote.
  if (facts.dirty === true) reasons.push('the worktree has uncommitted changes to tracked files');
  const verdicts = Array.isArray(facts.verdicts) ? facts.verdicts : [];
  for (const role of ROLES) {
    if (!verdicts.some((v) => v.role === role)) reasons.push(`${role}: no verdict`);
  }
  for (const v of verdicts) {
    // A packed review names the commit it read, so that commit decides. A review with no commit is refused: its file's
    // age or mtime says nothing about what it reviewed (a rerun of an old task, or a touch), so only a pack from a
    // clean tree, which writes the commit, counts before a merge.
    if (v.commit) {
      if (v.commit !== pr.headRefOid) reasons.push(`${v.role}: reviewed ${v.commit.slice(0, 7)}, not the pull request head, run it again`);
    } else {
      reasons.push(`${v.role}: no reviewed commit (pack the review from a clean tree with pack.mjs), run it again`);
    }
    for (const f of v.findings ?? []) {
      const known = KNOWN_SEVERITY.includes(f.severity);
      if (f.status === 'verified' && blocks(f.severity)) {
        reasons.push(known
          ? `${v.role}: ${clean(f.severity)} finding at ${clean(f.file)}`
          : `${v.role}: finding with no known severity at ${clean(f.file)}`);
      } else if (f.status === 'unverified' && blocks(f.severity)) {
        reasons.push(known
          ? `${v.role}: unverified ${clean(f.severity)} finding at ${clean(f.file)}, check it in the code and run the pass again`
          : `${v.role}: unverified finding with no known severity at ${clean(f.file)}, check it in the code and run the pass again`);
      }
    }
    if (v.verdict === 'changes' && !(v.findings ?? []).some((f) => blocks(f.severity))) {
      reasons.push(`${v.role}: changes verdict with no critical or high finding, check its findings and run the pass again`);
    }
  }
  const left = untickedForPerson(pr.body);
  if (left) reasons.push(`${left} finding(s) left for a person, not ticked in the pull request`);
  return { ready: reasons.length === 0, reasons };
}

// ---- command line (#299-04) ----
// Only reads: gh pr checks, gh pr view and git rev-parse. It never runs gh pr merge or gh pr review, so a run cannot
// change the PR; the lead does that by hand once the gate says READY.
const USAGE = 'usage: node tools/squad/gate.mjs --pr <n> --review <file> --security <file> [--repo <path>]';
// The same secret rule as pack.mjs: a finding may not make the gate read an env file, a key or git internals.
const SECRET = /(^|\/)(\.env[^/]*|.*\.(key|pem|p12|pfx|crt)|id_rsa[^/]*|\.npmrc|\.git|node_modules|\.ssh|\.config\/flow-tower)(\/|$)/i;
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : undefined; };
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// gh pr checks exits non-zero when a check fails or is pending, but it still prints the JSON on stdout: read that.
// Anything else that cannot be read counts as no checks, which the readiness rules then refuse.
function ciChecks(n, repo) {
  let out;
  try { out = run('gh', ['pr', 'checks', n, '--json', 'name,bucket'], repo); } catch (e) { out = e.stdout; }
  try {
    const list = JSON.parse(String(out ?? ''));
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

// A file is read only when its real path (symlinks followed) stays inside the repo and is not secret (guard.mjs).
// The file is read at its resolved path, not the path it was named by, so a symlink swapped in after the check
// cannot redirect the read. A file the repo does not track is not read either: the pass reviewed git's files, not
// scratch files, so a finding that quotes one stays unverified. Each path is read at most once per run: many findings often cite the same file.
export const readInRepo = (repo) => {
  const cache = new Map();
  return (p) => {
    if (cache.has(p)) return cache.get(p);
    let text = null;
    try {
      const abs = resolve(repo, p);
      const rel = relPosix(repo, abs);
      if (rel && !rel.startsWith('..') && !SECRET.test(rel)) {
        const real = realRelIfAllowed({ repo, abs, secret: SECRET, writable: /^/ });
        // ls-files exits non-zero for an untracked path, which throws into the catch below and leaves the text null.
        // The :(literal) magic stops git from reading the name as a pattern, so an untracked "src/*.tsx" cannot match "src/[id].tsx".
        if (real !== null) {
          execFileSync('git', ['ls-files', '--error-unmatch', '--', `:(literal)${real}`], { cwd: repo, stdio: 'ignore' });
          text = readFileSync(resolve(realpathSync(repo), real), 'utf8');
        }
      }
    } catch { text = null; }
    cache.set(p, text);
    return text;
  };
};

// Throws when the file holds no usable verdict; the caller turns that into a reason.
function verdictOf(role, file, readFile) {
  const text = readFileSync(file, 'utf8');
  const parsed = parseVerdict(text);
  return {
    role,
    verdict: parsed.verdict,
    commit: reviewedCommit(text),
    trimmed: trimmedKb(text),
    findings: parsed.findings.map((f) => checkFinding(f, readFile)),
  };
}

// Returns the exit code: 0 ready, 1 not ready, 2 bad usage.
async function main() {
  const started = Date.now();
  if (argv.includes('--help')) { stdout.write(`${USAGE}\n`); return 0; }
  const n = arg('pr');
  const review = arg('review');
  const security = arg('security');
  // The PR number goes into the gh call: digits only, so nothing else can ride along.
  if (!/^\d+$/.test(String(n ?? '')) || !review || !security || !existsSync(review) || !existsSync(security)) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  const repo = resolve(arg('repo') ?? run('git', ['rev-parse', '--show-toplevel'], process.cwd()).trim());
  const head = run('git', ['rev-parse', 'HEAD'], repo).trim();
  const view = JSON.parse(run('gh', ['pr', 'view', n, '--json', 'mergeable,isDraft,headRefOid,body'], repo));

  // Only tracked files count: untracked scratch files do not change what the review read from git.
  const dirty = run('git', ['status', '--porcelain', '--untracked-files=no'], repo).trim() !== '';
  const readFile = readInRepo(repo);
  const verdicts = [];
  const errors = [];
  for (const [role, file] of [['reviewer', review], ['security', security]]) {
    try { verdicts.push(verdictOf(role, file, readFile)); } catch (e) { errors.push(`${role}: ${clean(e.message)}`); }
  }
  const result = readiness({
    checks: ciChecks(n, repo),
    pr: { mergeable: view.mergeable, isDraft: view.isDraft, headRefOid: view.headRefOid, body: view.body },
    localHead: head,
    dirty,
    verdicts,
  });
  const reasons = [...errors, ...result.reasons];
  const lines = [result.ready && reasons.length === 0 ? `READY: #${n} can be merged` : `NOT READY: #${n}`];
  for (const r of reasons) lines.push(`- ${r}`);
  const unverified = verdicts.flatMap((v) => v.findings
    .filter((f) => f.status === 'unverified')
    .map((f) => `- ${v.role} ${clean(f.file)}: ${clean(f.reason)}`));
  if (unverified.length > 0) lines.push('Unverified findings (check them in the code before acting):', ...unverified);
  for (const v of verdicts.filter((x) => x.trimmed > 0)) {
    lines.push(`Note: ${v.role} pass saw a trimmed pack (cut ${v.trimmed} KB): rerun with a larger --max-kb or review the cut part`);
  }
  const text = `${lines.join('\n')}\n`;
  stdout.write(text);
  const trace = await openTrace(process.env, { tower: towerName(process.env, repo), project: projectOf(repo), job: issueOf(undefined, run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repo).trim()) });
  trace.event({
    kind: 'gate',
    name: `PR #${n}`,
    status: reasons.length === 0 ? 'ok' : 'error',
    started,
    ended: Date.now(),
    output: text,
    data: { commit: head, reasons },
  });
  trace.close();
  return reasons.length === 0 ? 0 : 1;
}

// Run directly, not imported: the realpath check means a symlinked path to this file still counts as the script.
const isMain = (() => {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  try { process.exitCode = await main(); } catch (e) { stderr.write(`${e.message}\n`); process.exitCode = 1; }
}
