// The real dependencies of the unattended lead (#320). runner-core.mjs runs on injected deps and does no I/O itself;
// this file makes them real. Short calls go through one injected exec(cmd, args, opts) -> { status, stdout, stderr };
// long stages (role runs, steps.sh, the reviewer run) go through stage, the same shape but async, so a deadline can stop
// them. The tests run the whole set with fakes and never reach git, gh or OpenRouter.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { env } from 'node:process';
import { commandArgv, loadConfig, modelFor } from './config.mjs';
import { parseVerdict } from './gate.mjs';
import { ROLES } from './roles.mjs';
import { isConcreteFile } from './runner-judge.mjs';
import { slugOf } from './runner-plan.mjs';
import { isNotRegular, lastLines, workTitle } from './runner-rules.mjs';
import { pathsOfStatus } from './step-scope.mjs';
import { ledgerPath, projectOf, readRuns, summarize } from './ledger.mjs';
import { openTrace, towerName } from './trace.mjs';

const TASK_NAME = /^[\w.-]+$/;
const RED_LINE = /^RED after step ([^:]+): (.*)$/;
const NOT_TOUCHED = 'files listed in the task were not touched';
const MISSING_LINE = /^files check: missing (.+)$/;

// A failed git or push call stops the issue, so the error names the command and carries its first stderr line.
const must = (r, what) => {
  if (r.status !== 0) throw new Error(`${what}: ${String(r.stderr ?? '').split('\n')[0]}`);
  return r;
};

// run.mjs prints its header (mode, reviewed, trimmed) before the model's answer and a `--- <model>` footer after it.
// A caller that reads the answer's first line would read the header, so the header and footer are stripped here.
// The header lines come in a fixed order, so each one is stripped only at its own position: a model line that starts with
// "mode: " after "reviewed: " is kept, and so is any line after the first one that does not match.
const HEADER = ['mode: ', 'reviewed: ', 'trimmed: '];
export function reportOf(stdout) {
  const lines = String(stdout ?? '').split('\n');
  let head = 0;
  while (head < HEADER.length && head < lines.length && lines[head].startsWith(HEADER[head])) head++;
  let end = lines.length;
  // The footer is only the last non-empty line. A `--- ` line earlier in the answer is part of the answer.
  let foot = lines.length - 1;
  while (foot >= head && lines[foot] === '') foot--;
  if (foot >= head && lines[foot].startsWith('--- ')) {
    end = foot;
    // The blank line before the footer is run.mjs's separator, not part of the answer.
    if (end > head && lines[end - 1] === '') end--;
  }
  return lines.slice(head, end).join('\n');
}

function runIdOf(stdout) {
  const footer = String(stdout ?? '').trimEnd().split('\n').pop();
  if (!footer.startsWith('--- ')) return null;
  return / · run (.+?)(?= · |$)/.exec(footer)?.[1] ?? null;
}

// The reviewer's verdict, or null when the answer has none: a verdict that is not JSON counts as no verdict.
function verdictOrNull(text) {
  try { return parseVerdict(text); } catch { return null; }
}

// pack.mjs and gate.mjs read the repo and the review files only, so they get the environment without the model key:
// a child that needs no key should not be able to read one. git and gh get it too: a project's git hooks run inside
// push, and those hooks are repo code the coder may have written.
export function envWithoutKey() {
  const copy = { ...env };
  delete copy.OPENROUTER_API_KEY;
  return copy;
}

function redOf(tail, issue) {
  const lines = tail.split('\n');
  const at = lines.findLastIndex((l) => l.startsWith('RED'));
  const line = at < 0 ? '' : lines[at];
  const m = RED_LINE.exec(line);
  if (!m) return null;
  const [, step, why] = m;
  if (why === 'commit failed') {
    const after = lines.slice(at + 1).join('\n').trimEnd();
    return { step, failure: after ? `${line}\n${lastLines(after, 20)}` : line, missing: [] };
  }
  const before = lines[at - 1] ?? '';
  const missing = why === NOT_TOUCHED ? (MISSING_LINE.exec(before)?.[1].split(', ') ?? []) : [];
  const head = missing.length ? `${before}\n` : '';
  const printed = /^see (.+)$/.exec(why)?.[1];
  const log = printed && resolve(printed);
  const ownLog = log && basename(log) === `check-${step}.log` && basename(dirname(log)).startsWith(`squad-${issue}-`)
    && dirname(dirname(log)) === tmpdir() && !isNotRegular(log);
  let text = '';
  if (ownLog) {
    try { text = `\n${lastLines(readFileSync(log, 'utf8'), 60)}`; } catch { text = ''; }
  }
  return { step, failure: `${head}${line}${text}`, missing };
}

// gh is the GitHub adapter from runner-gh.mjs; it is passed in so the runner builds it once and the core reads it here.
export function makeDeps({ repo, home, exec, runner, gh, now = Date.now, stage = exec }) {
  const squadDir = join(home, 'squad-runner');
  const outDir = join(squadDir, 'out');
  // The issue number from the last quality call: gate reads that call's review and security outputs.
  let lastIssue;

  // A fresh file per call, so a rerun never overwrites the task a previous run was given.
  function freshTask(prefix, text) {
    const dir = join(squadDir, 'tasks');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${prefix}-${randomUUID().slice(0, 8)}.md`);
    writeFileSync(file, text);
    return file;
  }

  // The files of one pack, as pack.mjs takes them: only concrete, existing, regular files inside the checkout.
  function packArgs(name, briefFile, cwd, issue, files, extra) {
    const kept = files.filter((p) => isConcreteFile(p) && existsSync(join(cwd, p)) && !isNotRegular(join(cwd, p)));
    return [join(runner, 'pack.mjs'), '--role', name, '--issue', String(issue), '--repo', cwd,
      '--base', 'origin/main', '--max-kb', '200', '--brief', briefFile, ...(kept.length ? ['--files', kept.join(',')] : []), ...extra];
  }

  function packedTask(name, briefFile, cwd, issue, pack) {
    const packed = exec('node', packArgs(name, briefFile, cwd, issue, pack.files, []), { env: envWithoutKey() });
    if (packed.status !== 0) return null;
    return freshTask(name, packed.stdout);
  }

  // Each follow-up's ask is the ask alone when it names no usable file, else the ask with the files it names, packed the same way.
  function followUpAsks(name, cwd, issue, then) {
    return then.map(({ ask, files }) => {
      if (!files.some((p) => isConcreteFile(p) && existsSync(join(cwd, p)) && !isNotRegular(join(cwd, p)))) return ask;
      const askFile = freshTask(name, ask);
      const packed = exec('node', packArgs(name, askFile, cwd, issue, files, ['--files-only']), { env: envWithoutKey() });
      return packed.status === 0 ? packed.stdout : null;
    });
  }

  // The caller names the issue, so every role run is charged to it, whatever its prompt says.
  // The models come from the main checkout's squad.json: the worktree's copy is the coder's to edit, so it never picks a model.
  async function role(name, prompt, cwd = repo, issue, pack) {
    const briefFile = freshTask(name, prompt);
    const file = pack ? packedTask(name, briefFile, cwd, issue, pack) : briefFile;
    if (file === null) return { ok: false, text: '' };
    const model = modelFor(loadConfig(repo), name);
    const then = pack?.then ?? [];
    const asks = followUpAsks(name, cwd, issue, then);
    if (asks.includes(null)) return { ok: false, text: '' };
    const thenFile = then.length ? freshTask(name, JSON.stringify(then.map((t, i) => ({ said: t.said, ask: asks[i] })))) : null;
    const args = [join(runner, 'run.mjs'), '--role', name, '--node', ROLES[name].node, '--task', file, '--repo', cwd,
      ...(issue !== undefined ? ['--issue', String(issue)] : []), ...(model ? ['--model', model] : []), ...(pack ? ['--oneshot'] : []),
      ...(pack ? ['--session', pack.session] : []), ...(thenFile ? ['--then', thenFile] : [])];
    const r = await stage('node', args);
    return { ok: r.status === 0, text: reportOf(r.stdout) };
  }

  // Every git call goes through here, so none of them gets the model key.
  const git = (args) => exec('git', args, { env: envWithoutKey() });

  function resumable(path, branch) {
    if (!existsSync(path)) return false;
    const head = git(['-C', path, 'rev-parse', '--abbrev-ref', 'HEAD']);
    if (head.status !== 0 || String(head.stdout).trim() !== branch) return false;
    const ahead = git(['-C', path, 'rev-list', '--count', 'origin/main..HEAD']);
    return ahead.status === 0 && Number(String(ahead.stdout).trim()) > 0;
  }

  // The branch and the folder are both derived from the issue, so the same issue always names the same place.
  function worktree(issue, resume = false) {
    const branch = `squad/${issue.number}-${slugOf(issue.title)}`;
    // Beside the repo, not under home: home holds the keys, and Flow Tower refuses to read files there.
    const parent = join(dirname(repo), `${basename(repo)}-squad`);
    const path = join(parent, String(issue.number));
    must(git(['-C', repo, 'fetch', 'origin', 'main']), 'git fetch');
    if (resume && resumable(path, branch)) {
      discard(path, issue.number, []);
      must(git(['-C', path, 'clean', '-fdX', '--', `tools/squad/tasks/${issue.number}`]), 'git clean');
      return { path, branch, resumed: true };
    }
    mkdirSync(parent, { recursive: true });
    // A failed issue keeps its worktree for inspection; a rerun is a new start, so the old folder is cleared first.
    if (existsSync(path)) git(['-C', repo, 'worktree', 'remove', '--force', path]);
    must(git(['-C', repo, 'worktree', 'add', '-B', branch, path, 'origin/main']), 'git worktree add');
    // A fresh worktree has no dependencies yet. The command is read from the main checkout, since the worktree's copy is the coder's to edit.
    const setup = commandArgv(loadConfig(repo).commands.setup);
    if (setup) must(exec(setup[0], setup.slice(1), { cwd: path, env: envWithoutKey(), timeout: 15 * 60 * 1000 }), 'setup');
    return { path, branch, resumed: false };
  }

  const stateFile = (n) => join(squadDir, 'state', `${projectOf(repo).replace(/[^A-Za-z0-9._-]/g, '-')}-${n}.json`);

  function saveRun(n, record) {
    mkdirSync(join(squadDir, 'state'), { recursive: true });
    const file = stateFile(n);
    const tmpFile = `${file}.${randomUUID().slice(0, 8)}.tmp`;
    writeFileSync(tmpFile, JSON.stringify(record));
    renameSync(tmpFile, file);
  }

  function savedRun(n) {
    try {
      const value = JSON.parse(readFileSync(stateFile(n), 'utf8'));
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
      return null;
    }
  }

  function clearRun(n) {
    rmSync(stateFile(n), { force: true });
  }

  const taskFolder = (path, n) => join(path, 'tools', 'squad', 'tasks', String(n));

  // The names come from the caller's plan, so a name that escapes the folder (../x.md) is refused before any write.
  function writeTasks(path, n, files) {
    const dir = taskFolder(path, n);
    mkdirSync(dir, { recursive: true });
    for (const { name, text } of files) {
      // '.' and '..' match the pattern, and a leading dot would make a hidden file: all three are refused.
      if (!TASK_NAME.test(name) || name === '.' || name === '..' || name.startsWith('.')) {
        throw new Error(`bad task file name: ${name}`);
      }
      writeFileSync(join(dir, name), text);
    }
    return dir;
  }

  // steps.sh is the one place that runs the repo's checks and commits each step. Its output is the evidence on a red run.
  // It comes from the runner folder, never the worktree: the coder may edit the worktree's copy on its branch, and that
  // copy would then run for the next steps. The worktree is only the folder the script works in (REPO).
  async function steps(path, dir, issue, adopt = []) {
    const coder = modelFor(loadConfig(repo), 'coder');
    const stepEnv = { ...env, REPO: path, CODER_MODEL: env.CODER_MODEL || coder };
    delete stepEnv.SQUAD_ADOPT;
    if (adopt.length) stepEnv.SQUAD_ADOPT = adopt.join(',');
    const r = await stage('bash', [join(runner, 'steps.sh'), String(issue.number), dir, '', workTitle(issue).slice(0, 60)],
      { env: stepEnv });
    const ok = r.status === 0;
    const commit = ok ? String(git(['-C', path, 'rev-parse', 'HEAD']).stdout ?? '').trim() || null : null;
    const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    return { ok, tail, commit, red: ok ? null : redOf(tail, issue.number) };
  }

  function leftovers(path) {
    const out = String(must(git(['-C', path, 'status', '--porcelain=v1', '-z', '--untracked-files=all']), 'git status').stdout);
    return pathsOfStatus(out).filter((p) => !p.startsWith('tools/squad/tasks/') && !p.includes(','));
  }

  function changed(path) {
    const out = String(must(git(['-C', path, 'diff', '-z', '--name-only', 'origin/main...HEAD']), 'git diff').stdout);
    return out.split('\0').filter(Boolean);
  }

  // Task files are ignored by squad init, so clean keeps them: the named ones are removed here.
  function discard(path, n, names) {
    must(git(['-C', path, 'reset', '--hard', 'HEAD']), 'git reset');
    must(git(['-C', path, 'clean', '-fd']), 'git clean');
    const dir = taskFolder(path, n);
    for (const name of names) rmSync(join(dir, name), { force: true });
  }

  // The lead's decisions on the review findings go to the trace store as 'decision' events. Off tracing records
  // nothing, and openTrace never rejects, so a failed record never stops the issue.
  async function decide(path, issue, decisions) {
    const trace = await openTrace(env, { tower: towerName(env, path), project: projectOf(path), job: issue.number });
    for (const d of decisions) {
      trace.event({ kind: 'decision', name: d.finding, status: d.outcome, started: now(), ended: now(), data: { reason: d.reason, commit: d.commit, who: 'script' } });
    }
    trace.close();
  }

  // One review pass: the pack is written to a task file, then run. Returns { text, verdict } with the run's text and its
  // verdict (null when the answer has none), or { error } when pack.mjs failed: a failed pack means the role must not run
  // on an empty or partial task.
  async function reviewPass(path, n, name, briefFile, model) {
    const packed = exec('node', [join(runner, 'pack.mjs'), '--role', name, '--issue', String(n), '--repo', path,
      '--base', 'origin/main', '--context', '--brief', briefFile], { env: envWithoutKey() });
    if (packed.status !== 0) {
      return { error: `pack failed for ${name}: ${String(packed.stderr ?? '').split('\n')[0]}` };
    }
    const file = freshTask(`${n}-${name}`, packed.stdout);
    const chosen = model ?? modelFor(loadConfig(repo), name);
    const args = [join(runner, 'run.mjs'), '--role', name, '--node', ROLES[name].node, '--task', file,
      '--issue', String(n), '--repo', path, ...(chosen ? ['--model', chosen] : [])];
    const text = (await stage('node', args)).stdout;
    return { text, verdict: verdictOrNull(text) };
  }

  async function reviewRole(path, n, name, briefFile) {
    const first = await reviewPass(path, n, name, briefFile);
    if (first.error || first.verdict) return first;
    return reviewPass(path, n, name, briefFile, loadConfig(repo).models.reviewer);
  }

  async function quality(path, issue, brief = '') {
    const n = issue.number;
    lastIssue = n;
    const briefFile = freshTask(`${n}-brief`, brief);
    const review = await reviewRole(path, n, 'reviewer', briefFile);
    if (review.error) return { ok: false, error: review.error };
    const security = await reviewRole(path, n, 'security', briefFile);
    if (security.error) return { ok: false, error: security.error };
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, `${n}-review.out`), review.text);
    writeFileSync(join(outDir, `${n}-security.out`), security.text);
    const ok = review.verdict !== null && security.verdict !== null;
    const runs = { reviewer: runIdOf(review.text), security: runIdOf(security.text) };
    const missing = [review.verdict === null && 'reviewer', security.verdict === null && 'security'].filter(Boolean);
    return ok
      ? { ok, review: review.verdict, security: security.verdict, runs }
      : { ok, review: review.verdict, security: security.verdict, runs, error: `no verdict from ${missing.join(' and ')}` };
  }

  // A rerun recreates the branch from origin/main, so a plain push of a branch already on origin is rejected. The
  // lease makes the force safe: it only replaces the remote branch we last saw. Only the runner's own squad/ branches
  // may be forced, so a bad branch name (main, for one) is refused before git runs.
  // The lease compares with the local remote-tracking ref, which goes stale when the remote branch was deleted after an
  // earlier run. Fetching with --prune first refreshes that ref, so the lease checks the remote as it is now. The fetch
  // may fail (offline, no remote branch); its failure is ignored, since the push reports any real problem.
  function push(path, branch) {
    if (!branch.startsWith('squad/')) throw new Error(`refusing to push ${branch}: not a squad/ branch`);
    git(['-C', path, 'fetch', '--prune', 'origin']);
    must(git(['-C', path, 'push', '--force-with-lease', '-u', 'origin', branch]), 'git push');
  }

  // gate.mjs exits 1 for NOT READY as well as for a crash, so the exit code alone cannot tell them apart. A crash prints
  // no NOT READY or READY line, and that must not post an empty gate text or label the issue squad:review.
  function gate(path, prUrl) {
    const pr = /\/pull\/(\d+)/.exec(String(prUrl ?? ''));
    if (!pr) throw new Error(`no PR number in ${prUrl}`);
    if (lastIssue === undefined) throw new Error('gate ran before quality');
    const n = lastIssue;
    const r = exec('node', [join(runner, 'gate.mjs'), '--pr', pr[1],
      '--review', join(outDir, `${n}-review.out`), '--security', join(outDir, `${n}-security.out`), '--repo', path],
      { env: envWithoutKey() });
    const out = String(r.stdout ?? '');
    if (r.status !== 0 && !out.startsWith('NOT READY')) {
      const why = String(r.stderr ?? '').split('\n')[0].trim();
      return { ready: false, text: `gate failed to run: ${why}` };
    }
    return { ready: out.startsWith('READY'), text: r.stdout };
  }

  // The cost of one issue, from the shared ledger. An issue with no runs reads 0.
  function spent(n) {
    return summarize(readRuns(ledgerPath({ ...env, FLOW_TOWER_HOME: home })), n).total.cost;
  }

  return { gh, role, worktree, saveRun, savedRun, clearRun, writeTasks, steps, leftovers, changed, discard, quality, push, gate, spent, decide, now };
}
