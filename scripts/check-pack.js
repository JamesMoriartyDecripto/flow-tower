import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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

function run(file, args, cwd, env, timeout = 180_000, direct = false) {
  const r = direct
    ? spawnSync(file, args, { cwd, env, encoding: 'utf8', timeout })
    : spawnSync(shellWord(file), args.map(shellWord), { cwd, env, encoding: 'utf8', shell: WINDOWS, timeout });
  return {
    status: r.status,
    stdout: r.stdout ?? '',
    text: `${r.stdout ?? ''}${r.stderr ?? ''}`,
    timedOut: r.error?.code === 'ETIMEDOUT' ? timeout / 1000 : undefined,
  };
}

function must(result, what) {
  if (result.timedOut) throw new Error(`${what} timed out after ${result.timedOut} s`);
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

async function waitForAnswer(url, headers, ms = 60_000) {
  const until = Date.now() + ms;
  while (!(await fetch(url, { headers }).then((r) => r.ok, () => false))) {
    if (Date.now() > until) throw new Error(`no answer from ${url}`);
    await new Promise((done) => setTimeout(done, 500));
  }
}

async function withServer(cli, args, work, env, headers, fn) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [cli, ...args, '--no-open', '--port', String(port)], { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const keep = (chunk) => { output = `${output}${chunk}`.slice(-2000); };
  server.stdout.on('data', keep);
  server.stderr.on('data', keep);
  try {
    await waitForAnswer(`${base}/api/workspace`, headers);
    return await fn(base);
  } catch (err) {
    err.message += `\nserver output:\n${output}`;
    throw err;
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
  }
}

async function browseApp(base, headers, during = async () => {}, remote = false) {
  const problems = [];
  const consoleErrors = [];
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ extraHTTPHeaders: headers });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${r.url()}`); });
    // The hub records jobs on its own machine only, so a remote viewer is refused /api/traces by design.
    const refusedByDesign = (r) => remote && r.status() === 403 && new URL(r.url()).pathname === '/api/traces';
    page.on('response', (r) => { if (r.status() >= 400 && !refusedByDesign(r)) problems.push(`${r.status()}: ${r.url()}`); });
    await page.goto(base);
    try {
      await page.waitForSelector('canvas', { timeout: 60_000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        webgl2: !!document.createElement('canvas').getContext('webgl2'),
        text: document.body.innerText.slice(0, 300),
      }));
      err.message += `\n${[...problems, ...consoleErrors.map((c) => `console error: ${c}`)].join('\n')}\nwebgl2: ${state.webgl2}\nbody text: ${state.text}`;
      throw err;
    }
    await during();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.fonts].some((f) => f.status === 'loaded'));
  } finally {
    await browser.close();
  }
  return problems;
}

async function openApp(bin, cli, work, env) {
  const problems = await withServer(cli, ['a.tower.yaml'], work, env, {}, async (base) => {
    const found = await browseApp(base, {}, () => must(run(bin, ['emit', '--url', base, '--kind', 'tool.start', '--tool', 'check-pack', '--message', 'check-pack ping'], work, env), 'emit --url'));
    const events = await fetch(`${base}/api/events`).then((r) => r.text());
    if (!events.includes('check-pack ping')) found.push('the emitted event is not in /api/events');
    return found;
  });
  if (problems.length) throw new Error(problems.join('\n'));
}

async function remoteViewerSeesPage(cli, work, env, tmp) {
  const hubHome = join(tmp, 'hub folder');
  mkdirSync(hubHome, { recursive: true });
  writeFileSync(join(hubHome, 'config.json'), JSON.stringify({ viewers: ['viewer@example.org'] }));
  const headers = { 'tailscale-user-login': 'viewer@example.org', 'x-forwarded-for': '192.0.2.1' };
  const hubEnv = { ...env, FLOW_TOWER_HOME: hubHome, FLOW_TOWER_TOKEN: 'ft_pack_check_token' };
  const problems = await withServer(cli, ['a.tower.yaml', '--hub'], work, hubEnv, headers, async (base) => {
    const found = await browseApp(base, headers, undefined, true);
    const configPath = join(hubHome, 'config.json').replaceAll('\\', '/');
    const fs = await fetch(`${base}/@fs${configPath.startsWith('/') ? '' : '/'}${configPath}`, { headers });
    if (fs.status !== 403) found.push(`${fs.status}: a config.json read through /@fs/ is not refused`);
    return found;
  });
  if (problems.length) throw new Error(problems.join('\n'));
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  const tmp = realpathSync.native(mkdtempSync(join(tmpdir(), 'flow tower pack ')));
  const home = join(tmp, 'home folder');
  const work = join(tmp, 'work folder');
  const repo = join(tmp, 'repo folder');
  const packDir = join(tmp, 'pack folder');
  const installDir = join(tmp, 'install folder');
  const bin = join(installDir, 'node_modules', '.bin', WINDOWS ? 'flow-tower.cmd' : 'flow-tower');
  const cli = join(installDir, 'node_modules', 'flow-tower', 'bin', 'flow-tower.js');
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
      return true;
    } catch (err) {
      failures += 1;
      console.log(`FAIL  ${name}\n${err.message.split('\n').map((l) => `        ${l}`).join('\n')}`);
      return false;
    }
  }

  let tarball;
  try {
    for (const dir of [home, work, repo, packDir, installDir]) mkdirSync(dir, { recursive: true });

    const packOk = await step('the pack holds what it should', () => {
      const packed = must(run('npm', ['pack', '--json', '--pack-destination', packDir], ROOT, env), 'npm pack');
      const [{ filename, files }] = JSON.parse(packed.slice(packed.indexOf('[')));
      tarball = join(packDir, filename);
      const tracked = must(run('git', ['ls-files'], ROOT, env), 'git ls-files').split('\n').filter(Boolean);
      const problems = shipProblems(files.map((f) => f.path), tracked);
      if (problems.length) throw new Error(problems.join('\n'));
    });
    const installed = packOk && await step('the tarball installs in a folder with a space', () => {
      must(run('npm', ['install', '--no-audit', '--no-fund', '--prefer-offline', tarball], installDir, env, 480_000), 'npm install');
    });
    if (!installed) {
      process.exitCode = 1;
      return;
    }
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
    await step('the app opens and shows an emitted event', () => openApp(bin, cli, work, env));
    await step('a remote viewer of an installed hub sees the page', () => remoteViewerSeesPage(cli, work, env, tmp));
    const prefix = join(tmp, 'global prefix');
    const globalEnv = { ...env, npm_config_prefix: prefix };
    const globalCopy = join(WINDOWS ? join(prefix, 'node_modules') : join(prefix, 'lib', 'node_modules'), 'flow-tower');
    const updatesItself = (from) => {
      must(run('npm', ['install', '-g', '--no-audit', '--no-fund', '--prefer-offline', tarball], installDir, globalEnv, 480_000), 'npm install -g');
      const manifest = join(globalCopy, 'package.json');
      writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, 'utf8')), version: '0.0.1' }, null, 2));
      const script = join(work, 'update-check.mjs');
      const updateModule = pathToFileURL(join(globalCopy, 'lib', 'cli', 'update.js')).href;
      writeFileSync(script, [
        `const { runUpdate, terminalIo } = await import(${JSON.stringify(updateModule)});`,
        `const info = { current: '0.0.1', latest: '9.9.9', url: 'https://example.invalid/release', newer: true };`,
        `process.exitCode = await runUpdate(info, ${JSON.stringify(globalCopy)}, { ...terminalIo(true), ask: async () => 'y' });`,
        '',
      ].join('\n'));
      const out = must(run(process.execPath, [script], from, globalEnv, 480_000, true), 'the update');
      if (!out.includes('updated 0.0.1 -> ')) throw new Error('the output does not say "updated 0.0.1 -> "');
      if (JSON.parse(readFileSync(manifest, 'utf8')).version === '0.0.1') throw new Error('package.json still says 0.0.1');
    };
    await step('a global install updates itself', () => updatesItself(work));
    await step('a global install updates itself from inside its own folder', () => updatesItself(globalCopy));
    if (!failures && values.out) {
      mkdirSync(resolve(values.out), { recursive: true });
      copyFileSync(tarball, join(resolve(values.out), basename(tarball)));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  process.exitCode = failures ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
