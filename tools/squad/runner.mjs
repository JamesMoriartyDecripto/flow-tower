// The unattended lead (#320) as a command: it polls the squad:go queue and works one issue at a time, on this laptop.
// node tools/squad/runner.mjs [--once] [--issue <n>] [--repo <path>] [--dry-run]
// One runner per home folder: a lock file holds the pid, so two runners never claim from the same queue at once.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { env, argv, exit } from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadConfig, taskRules } from './config.mjs';
import { envWithoutKey, makeDeps } from './runner-deps.mjs';
import { makeGh } from './runner-gh.mjs';
import { patientGh } from './runner-gh-patient.mjs';
import { workIssue } from './runner-core.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const USAGE = 'usage: node tools/squad/runner.mjs [--once] [--issue <n>] [--repo <path>] [--dry-run]';
const SIGNAL_REPORT_MS = 10000;
// One cap for every captured stream, so a stage that prints without end cannot grow the runner's memory.
const STAGE_MAX = 64 * 1024 * 1024;

// The queue label: gh issue view lists labels as objects with a name. Pure, so the --issue rule is testable.
export function isQueued(labels) {
  return Array.isArray(labels) && labels.some((l) => l?.name === 'squad:go');
}

// Plain argument parsing: the runner takes four flags, so no parser library is needed. A bad value throws with the usage.
export function parseArgs(args) {
  const out = { once: false, issue: undefined, repo: undefined, dryRun: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--once') out.once = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--issue' || a === '--repo') {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value\n${USAGE}`);
      if (a === '--repo') out.repo = v;
      else if (!/^[1-9]\d*$/.test(v)) throw new Error(`--issue must be a positive issue number, got "${v}"`);
      else out.issue = Number(v);
    } else throw new Error(`unknown argument: ${a}\n${USAGE}`);
  }
  return out;
}

const defaultIsAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

// Takes the lock with an exclusive create, so two runners cannot both win. A lock whose pid is dead is stale and is
// replaced once; a lock held by a live pid is refused, and the holder's pid is returned so the message can name it.
export function acquireLock(path, pid, isAlive = defaultIsAlive) {
  mkdirSync(dirname(path), { recursive: true });
  const tryCreate = () => {
    try { writeFileSync(path, String(pid), { flag: 'wx' }); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; }
  };
  if (tryCreate()) return { ok: true };
  const holder = Number(readFileSync(path, 'utf8').trim());
  if (Number.isInteger(holder) && holder > 0 && isAlive(holder)) return { ok: false, pid: holder };
  rmSync(path, { force: true });
  if (tryCreate()) return { ok: true };
  return { ok: false, pid: Number(readFileSync(path, 'utf8').trim()) };
}

// Removes the lock only when it still holds our pid, so a runner never deletes a lock another runner took over.
export function releaseLock(path, pid) {
  try { if (readFileSync(path, 'utf8').trim() === String(pid)) rmSync(path, { force: true }); } catch { /* already gone */ }
}

// The real process call behind the deps: arrays only, no shell. A missing binary or a signal reads as a failure.
// A timeout makes spawnSync kill the child and return an ETIMEDOUT error, which reads as a failure here.
// SIGKILL, not SIGTERM: a child that ignores SIGTERM would otherwise hold spawnSync until it exits on its own.
function realExec(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', input: opts.input, cwd: opts.cwd, env: opts.env ?? env,
    maxBuffer: STAGE_MAX, timeout: opts.timeout, killSignal: 'SIGKILL' });
  // A timed-out child gives an empty stderr, so the error message (ETIMEDOUT) is the reason, not the empty string.
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
}

// The long stages (role runs, steps.sh, reviewers) run async in their own process group, so the event loop stays free for
// the signal handler and a deadline can kill the whole group. A child that ignores SIGTERM is killed with SIGKILL.
export function stageExec(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env ?? env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    opts.onSpawn?.(child);
    const killGroup = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group already exited */ } };
    let out = '';
    let err = '';
    let timedOut = false;
    let done = false;
    const timer = opts.deadline === undefined
      ? undefined
      : setTimeout(() => { timedOut = true; killGroup(); }, Math.max(1, opts.deadline - Date.now()));
    // Settles once. A timeout settles on 'close', after the child is reaped, so its pid is gone when the caller sees the error.
    const finish = (value, failure) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (failure) reject(failure);
      else resolve(value);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    // Keeps the end of each stream: the report and the last lines of a red step are what callers read.
    child.stdout.on('data', (d) => { out = (out + d).slice(-STAGE_MAX); });
    child.stderr.on('data', (d) => { err = (err + d).slice(-STAGE_MAX); });
    // A child that exits before it reads its input closes stdin with EPIPE; that is not an error for the caller.
    child.stdin.on('error', () => {});
    child.stdin.end(opts.input);
    // A child that exits can leave a grandchild holding the pipes open, so the rest of the group is killed here.
    child.on('exit', killGroup);
    child.on('error', (e) => finish({ status: 1, stdout: '', stderr: e.message }));
    child.on('close', (code, signal) => {
      if (timedOut) finish(null, new Error(`timeout after ${opts.minutes} min: the running stage was stopped`));
      else finish({ status: code ?? 1, stdout: out, stderr: err || signal || '' });
    });
  });
}

// The direct gh and git calls in main(): the same key-less env as the deps, since a git hook runs repo code.
const quietExec = (cmd, args, opts = {}) => realExec(cmd, args, { ...opts, env: envWithoutKey() });

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

// The polling loop's decision after a failed queue read. A one-shot run (--once or --issue) reports the error and exits;
// a polling runner keeps going, because one transient gh failure must not stop an unattended lead. Pure, so it is testable.
export function nextAction({ once, error }) {
  return once ? 'exit' : 'retry';
}

// The first line of an error, so a long gh trace does not flood the log.
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

// The one place the deps are built: main and the tests both call it, so a dep the core needs cannot go missing here.
// gh runs without the model key, the same as the git calls in runner-deps.mjs.
export function buildDeps({ repo, home, exec, runner, nameWithOwner, stage, sleep: wait = sleep }) {
  const plain = makeGh((cmd, args, opts = {}) => exec(cmd, args, { ...opts, env: opts.env ?? envWithoutKey() }), nameWithOwner);
  const gh = patientGh(plain, { sleep: wait });
  return makeDeps({ repo, home, exec, runner, gh, stage });
}

async function main(args) {
  const opts = parseArgs(args);
  let repo = opts.repo;
  if (repo === undefined) {
    // Outside a checkout the runner has no repo to work in, so it stops here with the folder it was started from.
    const top = quietExec('git', ['rev-parse', '--show-toplevel']);
    if (top.status !== 0) throw new Error(`not a git repository: ${process.cwd()}`);
    repo = top.stdout.trim();
  }
  repo = resolve(repo);
  const home = env.FLOW_TOWER_HOME || join(homedir(), '.config', 'flow-tower');
  const config = loadConfig(repo);
  const limits = { usdPerIssue: config.runner.usdPerIssue, minutes: config.runner.minutes, fixRounds: config.runner.fixRounds, rules: taskRules(config),
    // A project without the tests skill file gets no Skills line: a missing skill would stop the run.
    testSkill: existsSync(join(repo, 'tools', 'squad', 'skills', 'tests.md')) ? 'tests' : '' };

  // gh needs owner/name for -R; the repo's own remote gives it, so the runner never guesses a repository.
  const named = quietExec('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { cwd: repo });
  if (named.status !== 0) throw new Error(`gh repo view failed: ${named.stderr.split('\n')[0]}`);
  const nameWithOwner = named.stdout.trim();
  // The stage deadline is the run's time limit, set only while a stage runs; the child in progress is kept for the signal.
  let running;
  let deadline;
  const stage = (cmd, args, o = {}) => stageExec(cmd, args, { ...o, deadline, minutes: limits.minutes, onSpawn: (c) => { running = c; } });
  const deps = buildDeps({ repo, home, exec: realExec, runner: HERE, nameWithOwner, stage });

  // --issue works an issue only when it carries squad:go, so a manual run cannot skip the queue's label rule.
  const nextIssues = () => {
    if (opts.issue === undefined) return deps.gh.queue();
    const issue = deps.gh.issue(opts.issue);
    if (!isQueued(issue.labels)) throw new Error(`#${opts.issue} is not labelled squad:go`);
    return [issue];
  };

  if (opts.dryRun) {
    const issues = nextIssues();
    console.log(`limits: ${JSON.stringify(limits)} pollMinutes: ${config.runner.pollMinutes}`);
    console.log(issues.length ? issues.map((i) => `#${i.number} ${i.title}`).join('\n') : 'queue empty');
    return 0;
  }

  // The lock is taken before any claim, so a second runner exits here instead of racing the first one.
  const lock = join(home, 'squad-runner', 'lock');
  const me = process.pid;
  const got = acquireLock(lock, me);
  if (!got.ok) throw new Error(`another runner is working (pid ${got.pid})`);
  const release = () => releaseLock(lock, me);
  // The issue in progress, so a signal can report it as failed instead of leaving it squad:running with no comment.
  let current;
  // Signals exit through process.exit, so the 'exit' handler above still removes the lock. The handler runs during a stage,
  // because long stages no longer block the event loop; the stage's group is killed first, so it cannot keep working.
  // The report is best effort: gh is synchronous, so a hang can only be cut by the child timeout. The report gets one
  // 10 s deadline in total, and each gh call gets what is left of it; a failure is printed and ignored.
  let stopping = false;
  const onSignal = (code) => {
    if (stopping) return;
    stopping = true;
    if (running && running.exitCode === null && running.signalCode === null) {
      try { process.kill(-running.pid, 'SIGKILL'); } catch { /* the group already exited */ }
    }
    if (current !== undefined) {
      const deadline = Date.now() + SIGNAL_REPORT_MS;
      const signalGh = makeGh((cmd, args, o = {}) => realExec(cmd, args,
        { ...o, env: envWithoutKey(), timeout: Math.max(1, deadline - Date.now()) }), nameWithOwner);
      try {
        signalGh.fail(current, 'runner stopped (signal)');
      } catch (e) {
        console.error(`could not report the stop of #${current}: ${firstLine(e)}`);
      }
    }
    release();
    exit(code);
  };
  process.on('exit', release);
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(sig, () => { onSignal(code); });

  const once = opts.once || opts.issue !== undefined;
  // A pass per poll: the first issue of the queue, one at a time. The sleep is the poll gap, not a retry delay.
  for (;;) {
    let issues;
    try {
      issues = nextIssues();
    } catch (e) {
      if (nextAction({ once, error: e }) === 'exit') throw e;
      console.log(`poll failed: ${firstLine(e)}`);
      await sleep(config.runner.pollMinutes * 60000);
      continue;
    }
    if (!issues.length) console.log('queue empty');
    else {
      const issue = issues[0];
      current = issue.number;
      deadline = Date.now() + limits.minutes * 60000;
      const outcome = await workIssue(issue, deps, limits);
      deadline = undefined;
      current = undefined;
      console.log(`#${issue.number} -> ${outcome}`);
    }
    if (once) return 0;
    await sleep(config.runner.pollMinutes * 60000);
  }
}

// Run directly, not imported: tests import the helpers above without starting a loop.
// The realpath check means a symlinked path to this file still counts as the script.
const isMain = (() => {
  try { return realpathSync(argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  main(argv.slice(2)).then((code) => { exit(code); }, (e) => { console.error(e.message); exit(1); });
}
