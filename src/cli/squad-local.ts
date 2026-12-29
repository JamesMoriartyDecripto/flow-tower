/**
 * Portable Dev Squad doctor (#334): `squad doctor <dir>` checks that a project is ready for the squad's runner
 * scripts with no paid call, no repository code run and no SDK. The lead is the user's current coding session
 * (Pi, Codex, Claude Code, Hermes), which drives the squad through the flow-tower-squad skill. There is no
 * autonomous run entry here: `squad run` only explains how to start the work in the current harness.
 * The one external program is a fixed `git --version` probe, started without a shell and injected for tests.
 */
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, statSync, type Stats } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { userHome } from '../core/secrets.ts';
import { onPath } from './squad-detect.ts';
// The runner's own loader: doctor and `squad run` must agree on what a valid squad.json is. It only reads data.
import { loadConfig } from '../../tools/squad/config.mjs';

/** A finished subprocess: status null means it did not run to an exit code (missing binary, signal). */
export interface Probe { status: number | null; stdout: string; stderr: string; error?: Error }
/** Starts a fixed binary with an argument list, no shell, optionally from a given folder. Injected so tests can fake it. */
export type Exec = (cmd: string, args: string[], opts?: { cwd?: string }) => Probe;

export interface Check { name: string; ok: boolean; detail: string }

/** The OpenRouter key file: the same user-folder file the squad key command writes (see squad.ts). */
const DOT = '.' + 'env';
const KEY_LINE = /^\s*OPENROUTER_API_KEY=(.*)$/m;
const KEY_NAME = 'OPENROUTER_API_KEY';
/** The lowest Node that strips TypeScript types, which the flow-tower CLI itself needs (see bin/commands.js). */
const MIN_NODE = [22, 12, 0];
/**
 * Every runner file init distributes into tools/squad/ (a static registry: the set is fixed per release). A missing one
 * means a partial install. Only the regular files are checked; they are never executed here.
 */
export const RUNNER_FILES = [
  'args.mjs', 'batch.mjs', 'batch.d.mts', 'config.mjs', 'config.d.mts', 'cost.mjs', 'decide.mjs', 'ev.sh', 'files-check.mjs',
  'gate.mjs', 'guard.mjs', 'ledger.mjs', 'log-prune.mjs', 'mode.mjs', 'mode.d.mts', 'oneshot.mjs', 'pack.mjs', 'pack-context.mjs', 'prs.mjs',
  'redact.mjs', 'roles.mjs', 'run.mjs', 'runner-core.mjs', 'runner-deps.mjs', 'runner-gh.mjs', 'runner-gh-patient.mjs', 'runner-judge.mjs', 'runner-plan.mjs', 'runner-quality.mjs', 'runner-recover.mjs', 'runner-rules.mjs', 'runner.mjs', 'skills.d.mts', 'skills.mjs', 'step-limit.mjs', 'step-scope.mjs', 'steps.sh', 'tool-schema.mjs', 'trace-store.mjs', 'trace.mjs',
];

const defaultExec: Exec = (cmd, args, opts) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: 'pipe', shell: false, cwd: opts?.cwd });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error };
};

/** The project's git root, or undefined when the folder is not in a git repository. */
export function gitRoot(dir: string, exec: Exec = defaultExec): string | undefined {
  const r = exec('git', ['-C', dir, 'rev-parse', '--show-toplevel']);
  return r.status === 0 ? r.stdout.trim() : undefined;
}

/** Whether `version` (like "v22.12.0") is at least MIN_NODE. Unparseable input is not accepted. */
export function nodeAtLeastMin(version: string): boolean {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!m) return false;
  const got = [Number(m[1]), Number(m[2]), Number(m[3])];
  for (let i = 0; i < MIN_NODE.length; i++) {
    if (got[i] !== MIN_NODE[i]) return got[i] > MIN_NODE[i];
  }
  return true;
}

/** The entry's lstat, or undefined when absent. lstat does not follow links, so a symlink is never a regular file. */
function entry(path: string): Stats | undefined {
  try { return lstatSync(path); } catch { return undefined; }
}

/**
 * Whether the OpenRouter key is set: presence only, never the value. Environment first, then each key file in order.
 * A string is one file; the first file that holds the key wins.
 */
export function credentialSource(env: NodeJS.ProcessEnv, keyFiles: string | string[]): string | undefined {
  if (env[KEY_NAME]?.trim()) return `environment (${KEY_NAME})`;
  for (const keyFile of [keyFiles].flat()) {
    // A directory, a FIFO or an unreadable file counts as no key: doctor must report it, never throw on it.
    try {
      if (!statSync(keyFile).isFile()) continue;
      const m = KEY_LINE.exec(readFileSync(keyFile, 'utf8'));
      if (m?.[1]?.trim()) return keyFile;
    } catch { /* absent or unreadable: the same as no key */ }
  }
  return undefined;
}

/**
 * Reduces a loader error to a fixed reason. JSON parse errors can quote the file's text and a bad-dir error quotes
 * the value, so only the reason words are kept: the detail never carries config content.
 */
function safeReason(e: unknown): string {
  if ((e as NodeJS.ErrnoException)?.code === 'EACCES' || (e as NodeJS.ErrnoException)?.code === 'EPERM') return 'not readable';
  const msg = e instanceof Error ? e.message : '';
  if (msg.includes('not valid JSON')) return 'not valid JSON';
  if (msg.includes('the config must be a JSON object')) return 'the config must be a JSON object';
  // Loader key errors read `"key" <reason>`; the reason may quote a value, so it is cut at the first colon or quote.
  const m = /"([\w.]+)" ((?:must|may|has a bad dir)[^:"]*)/.exec(msg);
  return m ? `"${m[1]}" ${m[2]}`.trim() : 'not readable or not valid';
}

/**
 * The squad config check, through the runner's loader (config.mjs), from the git root as run.mjs does.
 * A non-regular file (directory, FIFO) is refused before the loader reads it, so no read can block or throw a stack.
 * The loaded check command comes back with the Check, so doctor never loads the config a second time.
 */
function configCheck(root: string, file: string, dir: string): { check: Check; command?: string; skills?: Record<string, string[]> } {
  const name = 'squad config';
  const st = entry(file);
  if (!st) return { check: { name, ok: false, detail: `missing: run flow-tower squad init ${dir}` } };
  if (!st.isFile()) return { check: { name, ok: false, detail: `${file}: not a regular file` } };
  try {
    accessSync(file, constants.R_OK);
    const cfg = loadConfig(root);
    return { check: { name, ok: true, detail: file }, command: cfg.commands.check, skills: cfg.skills };
  } catch (e) {
    return { check: { name, ok: false, detail: `${file}: ${safeReason(e)}` } };
  }
}

/** Paths of the installed squad inside a project root. */
function layout(root: string) {
  const squadDir = join(root, 'tools', 'squad');
  return { squadDir, config: join(squadDir, 'squad.json') };
}

/** A top-level Python module name: the only form probed, since a dotted name imports its parent packages. */
const PY_MODULE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Whether the configured check command can start. `python -m <module>` is probed with importlib's find_spec, which
 * finds the module without executing it, so the repo's code never runs. The name is an argument, never code.
 * Only a bare program name found on PATH is started for the probe: a path with `/` could be a repo file, and doctor
 * never runs repo code, so such a path only has to exist in the repo root. A dotted `-m` name and any other command
 * take that same generic check. The runner splits the command on whitespace and starts it without a shell, so this does the same.
 */
function checkCommand(check: string, root: string, exec: Exec): Check {
  const name = 'check command';
  const argv = check.trim().split(/\s+/);
  const pyModule = argv[1] === '-m' && PY_MODULE.test(argv[2] ?? '') && !argv[0].includes('/') && onPath(argv[0])
    ? argv[2]
    : undefined;
  let ok: boolean;
  if (pyModule) {
    const probe = 'import importlib.util,sys; sys.exit(0 if importlib.util.find_spec(sys.argv[1]) else 1)';
    // `python -c` puts the current folder on sys.path, and startup imports any sitecustomize.py found there. The system
    // temp folder is shared, so another user could plant one there. A folder made for this probe (mkdtemp, mode 0700) is
    // empty and private; the interpreter's and user's site-packages still load.
    const dir = mkdtempSync(join(tmpdir(), 'flow-tower-doctor-'));
    try {
      const r = exec(argv[0], ['-c', probe, pyModule], { cwd: dir });
      ok = r.status === 0 && !r.error;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } else {
    // The runner starts the check from the repo root, so a relative path is resolved there, not from the process cwd.
    ok = argv[0].includes('/') ? existsSync(resolve(root, argv[0])) : onPath(argv[0]);
  }
  return {
    name,
    ok,
    detail: ok ? check : `cannot start "${check}": install it or set commands.check in tools/squad/squad.json`,
  };
}

/**
 * Whether each configured skill has its Markdown file. Only the lstat is read: a symlink or a folder with the name is
 * missing, and the file is never opened, so doctor reads no skill text.
 */
function skillsCheck(squadDir: string, names: string[]): Check {
  const missing = names.filter((n) => !entry(join(squadDir, 'skills', `${n}.md`))?.isFile());
  return {
    name: 'skills',
    ok: missing.length === 0,
    detail: missing.length === 0
      ? `${names.length} present`
      : `missing: ${missing.join(', ')}: add tools/squad/skills/<name>.md or remove it from squad.json skills`,
  };
}

/** The check for a fixed prerequisite binary, probed with its `--version`. Never a repo script. */
function gitCheck(exec: Exec): Check {
  const r = exec('git', ['--version']);
  const ok = r.status === 0 && !r.error;
  return { name: 'git on PATH', ok, detail: ok ? r.stdout.trim().split('\n')[0] : 'install git and make sure it is on PATH' };
}

/**
 * Every doctor check, in order. Makes no paid or model call and starts only `git --version`, `git rev-parse` and,
 * for a `python -m <module>` check, the interpreter's find_spec probe. Doctor never runs code of the repo or its tests.
 * Node is read from the running process, not probed. A failing check says what to do next.
 */
export function doctor(dir: string, opts: { exec?: Exec; env?: NodeJS.ProcessEnv; keyFile?: string; nodeVersion?: string } = {}): Check[] {
  const exec = opts.exec ?? defaultExec;
  const env = opts.env ?? process.env;
  const keyFile = opts.keyFile ?? join(userHome(), DOT);
  const nodeVersion = opts.nodeVersion ?? process.versions.node;
  const checks: Check[] = [];

  const root = gitRoot(dir, exec);
  checks.push({ name: 'git repository', ok: !!root, detail: root ?? `not a git repository: ${dir}` });
  if (!root) return checks;

  const p = layout(root);
  const node = nodeAtLeastMin(nodeVersion);
  checks.push({
    name: 'node version',
    ok: node,
    detail: node ? `v${nodeVersion.replace(/^v/, '')}` : `Node ${MIN_NODE.join('.')} or newer is needed (found v${nodeVersion.replace(/^v/, '')})`,
  });

  const config = configCheck(root, p.config, dir);
  checks.push(config.check);
  // Only a config that loaded has a check command to probe.
  if (config.command !== undefined) checks.push(checkCommand(config.command, root, exec));
  // Skill names are listed per role, and one skill can be named by several roles, so they are de-duplicated first.
  const skills = [...new Set(Object.values(config.skills ?? {}).flat())];
  if (skills.length > 0) checks.push(skillsCheck(p.squadDir, skills));

  const missing = RUNNER_FILES.filter((f) => !entry(join(p.squadDir, f))?.isFile());
  checks.push({
    name: 'runner files',
    ok: missing.length === 0,
    detail: missing.length === 0 ? `${RUNNER_FILES.length} present` : `missing: ${missing.join(', ')}: run flow-tower squad init ${dir} --force`,
  });

  checks.push(gitCheck(exec));

  // run.mjs also reads the git-ignored key file of the main checkout: the parent of the shared git folder.
  const common = exec('git', ['rev-parse', '--git-common-dir'], { cwd: root });
  const mainKey = common.status === 0 ? [join(dirname(resolve(root, common.stdout.trim())), DOT)] : [];
  const cred = credentialSource(env, [...new Set([keyFile, join(root, DOT), ...mainKey])]);
  checks.push({
    name: 'OpenRouter key',
    ok: !!cred,
    detail: cred ? `found in ${cred}` : `missing: run flow-tower squad key, or export ${KEY_NAME}`,
  });

  checks.push({
    name: 'trust',
    ok: true,
    detail: 'the squad runs the repo\'s own checks and tests: use it only on code and tests you trust. Your current session is the lead.',
  });
  return checks;
}

/**
 * The answer to `squad run`. The portable runner has no autonomous run entry, so nothing is started and the
 * command fails. The message points at the harness-based path, so the user is not left guessing.
 */
export function unsupportedRun(): number {
  console.error([
    'squad run is not available: this CLI does not run issues by itself, so nothing was started.',
    'Use your current harness with the flow-tower-squad skill: ask it to use the Dev Squad on the issue.',
    'The lead plans and writes task files; the squad\'s models do the coding through tools/squad/steps.sh.',
    'Run `flow-tower squad doctor <dir>` first, and `flow-tower install-skill --target <harness>` if the skill is missing.',
  ].join('\n'));
  return 2;
}
