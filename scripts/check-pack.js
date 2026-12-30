import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const WINDOWS = process.platform === 'win32';
const shellWord = (word) => (WINDOWS && word.includes(' ') ? `"${word}"` : word);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REQUIRED = [
  'lib/cli/validate.js',
  'bin/flow-tower.js',
  'skills/flow-tower/SKILL.md',
  'docs/generate-a-tower.md',
  'examples/dev-squad/dev-squad.tower.yaml',
  'tools/squad/run.mjs',
  'index.html',
  'vite.config.ts',
];
const NOT_SHIPPED = ['tests/', 'e2e/', 'tools/squad/tasks/', '.github/', '.claude/'];

/** One line for each file of a pack list that must not ship, and for each required path it lacks. `tracked` is `git ls-files`. */
export function shipProblems(files, tracked) {
  const tracking = new Set(tracked);
  const problems = [];
  for (const f of files) {
    if (!f.startsWith('lib/') && !tracking.has(f)) problems.push(`${f}: not tracked by git`);
    if (NOT_SHIPPED.some((folder) => f.startsWith(folder))) problems.push(`${f}: must not ship`);
    if (f.split('/').at(-1).startsWith('.env')) problems.push(`${f}: must not ship (environment file)`);
    if (f.endsWith('.log') && !f.startsWith('examples/')) problems.push(`${f}: must not ship (log)`);
  }
  for (const path of REQUIRED) {
    if (!files.includes(path)) problems.push(`${path}: missing from the package`);
  }
  return problems;
}

function run(file, args, cwd, env) {
  const r = spawnSync(shellWord(file), args.map(shellWord), { cwd, env, encoding: 'utf8', shell: WINDOWS, timeout: 180_000 });
  return { status: r.status, stdout: r.stdout ?? '', text: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function must(result, what) {
  if (result.status !== 0) {
    const lines = result.text.trim().split('\n').slice(-5).join('\n');
    throw new Error(`${what} exited ${result.status}\n${lines}`);
  }
  return result.stdout;
}

function freePort() {
  return new Promise((ok, fail) => {
    const probe = createServer();
    probe.on('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => ok(port));
    });
  });
}

async function waitForAnswer(url, ms = 60_000) {
  const until = Date.now() + ms;
  while (!(await fetch(url).then((r) => r.ok, () => false))) {
    if (Date.now() > until) throw new Error(`no answer from ${url}`);
    await new Promise((done) => setTimeout(done, 500));
  }
}

async function openApp(bin, work, env) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(shellWord(bin), ['a.tower.yaml', '--no-open', '--port', String(port)], { cwd: work, env, shell: WINDOWS, stdio: 'ignore' });
  try {
    await waitForAnswer(`${base}/api/workspace`);
    const problems = [];
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
      const page = await browser.newPage();
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${r.url()}`); });
      page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
      await page.goto(base);
      await page.waitForSelector('canvas', { timeout: 60_000 });
      must(run(bin, ['emit', '--url', base, '--kind', 'tool.start', '--tool', 'check-pack', '--message', 'check-pack ping'], work, env), 'emit --url');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => [...document.fonts].some((f) => f.status === 'loaded'));
    } finally {
      await browser.close();
    }
    const events = await fetch(`${base}/api/events`).then((r) => r.text());
    if (!events.includes('check-pack ping')) problems.push('the emitted event is not in /api/events');
    if (problems.length) throw new Error(problems.join('\n'));
  } finally {
    server.kill();
  }
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  const tmp = mkdtempSync(join(tmpdir(), 'flow tower pack '));
  const home = join(tmp, 'home folder');
  const work = join(tmp, 'work folder');
  const repo = join(tmp, 'repo folder');
  const packDir = join(tmp, 'pack folder');
  const installDir = join(tmp, 'install folder');
  const bin = join(installDir, 'node_modules', '.bin', WINDOWS ? 'flow-tower.cmd' : 'flow-tower');
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    XDG_CACHE_HOME: join(tmp, 'cache folder'),
    FLOW_TOWER_HOME: join(tmp, 'user folder'),
    FLOW_TOWER_NO_UPDATE_CHECK: '1',
  };
  let failures = 0;

  async function step(name, fn) {
    try {
      await fn();
      console.log(`ok    ${name}`);
    } catch (err) {
      failures += 1;
      console.log(`FAIL  ${name}\n${err.message.split('\n').map((l) => `        ${l}`).join('\n')}`);
    }
  }

  let tarball;
  try {
    for (const dir of [home, work, repo, packDir, installDir]) mkdirSync(dir, { recursive: true });

    await step('the pack holds what it should', () => {
      const packed = must(run('npm', ['pack', '--json', '--pack-destination', packDir], ROOT, env), 'npm pack');
      const [{ filename, files }] = JSON.parse(packed.slice(packed.indexOf('[')));
      tarball = join(packDir, filename);
      const tracked = must(run('git', ['ls-files'], ROOT, env), 'git ls-files').split('\n').filter(Boolean);
      const problems = shipProblems(files.map((f) => f.path), tracked);
      if (problems.length) throw new Error(problems.join('\n'));
    });
    await step('the tarball installs in a folder with a space', () => {
      must(run('npm', ['install', '--no-audit', '--no-fund', tarball], installDir, env), 'npm install');
    });
    await step('--version equals package.json', () => {
      const version = must(run(bin, ['--version'], work, env), '--version').trim();
      const expected = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
      if (version !== expected) throw new Error(`printed ${version}, package.json says ${expected}`);
    });
    await step('init, then validate a.tower.yaml with no error', () => {
      must(run(bin, ['init', 'a.tower.yaml'], work, env), 'init');
      must(run(bin, ['validate', 'a.tower.yaml'], work, env), 'validate');
    });
    await step('validate dev-squad by name', () => {
      must(run(bin, ['validate', 'dev-squad'], work, env), 'validate dev-squad');
    });
    await step('copy --list names dev-squad', () => {
      if (!must(run(bin, ['copy', '--list'], work, env), 'copy --list').includes('dev-squad')) throw new Error('dev-squad is not listed');
    });
    await step('guide prints the procedure', () => {
      if (!must(run(bin, ['guide'], work, env), 'guide').trim()) throw new Error('empty output');
    });
    await step('install-skill into the temporary home', () => {
      must(run(bin, ['install-skill'], work, env), 'install-skill');
      if (!existsSync(join(home, '.claude', 'skills', 'flow-tower', 'SKILL.md'))) throw new Error('SKILL.md not written');
    });
    await step('squad init in a new git repository', () => {
      must(run('git', ['init', '-q', repo], work, env), 'git init');
      must(run(bin, ['squad', 'init', repo, '--check', 'true'], work, env), 'squad init');
      if (!existsSync(join(repo, 'tools', 'squad', 'run.mjs'))) throw new Error('tools/squad/run.mjs not written');
    });
    await step('emit to a dead url exits 0', () => {
      must(run(bin, ['emit', '--kind', 'custom', '--url', 'http://127.0.0.1:1'], work, env), 'emit');
    });
    await step('the app opens and shows an emitted event', () => openApp(bin, work, env));
    if (!failures && values.out) {
      mkdirSync(resolve(values.out), { recursive: true });
      copyFileSync(tarball, join(resolve(values.out), basename(tarball)));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  process.exitCode = failures ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
