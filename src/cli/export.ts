/**
 * `flow-tower export <tower file | dir> --pdf [--level 1|2|3] [--out <file.pdf>] [--port N]`
 *
 * Starts a flow-tower server for the path, prints the document view in headless Chromium, runs the blocking
 * checks (src/core/doc-check.ts) and writes the PDF only when every check passes. Any failure prints every
 * failed check and exits 1 with no file written. The server is stopped on every exit, Ctrl-C included.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { argv, env, exit } from 'node:process';
import { fileURLToPath } from 'node:url';
import type { Browser } from '@playwright/test';
import { coverage } from '../core/doc-check.ts';
import { loadLibrary } from '../core/loader.ts';
import { launchChromium } from './browser.ts';
import { isMainModule } from './main-module.ts';
import { pageCount, printDocument, workspaceFactsOf } from './printDoc.ts';

/** The file-name slug; the app's own copy lives in exportSvg.ts, which Node cannot load here (extensionless imports). */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'tower';

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGE_TIMEOUT_MS = 120_000;
const INSTALL_HINT = 'install a browser: npx playwright install chromium';

/** Level 4 is the library: it needs a directory, since one file is one tower and not a library. */
interface Options { target: string; level: 1 | 2 | 3 | 4; out?: string; port?: number }

/** A free loopback port: the OS picks one, we read it back and release it for the server. */
function freePort(): Promise<number> {
  return new Promise((ok, fail) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', fail);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => ok(port));
    });
  });
}

/** Polls the server until its workspace answers, or the deadline passes. */
async function waitForServer(base: string, timeoutMs: number, signal: AbortSignal): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !signal.aborted) {
    try {
      const res = await fetch(`${base}/api/workspace`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`the server did not answer at ${base} within ${timeoutMs / 1000} s`);
}

/** Starts `bin/flow-tower.js <path> --no-open --port <p>` with a throwaway user folder. */
function startServer(target: string, port: number, home: string): ChildProcess {
  return spawn(process.execPath, [join(pkgRoot, 'bin', 'flow-tower.js'), target, '--no-open', '--port', String(port)], {
    env: { ...env, FLOW_TOWER_NO_UPDATE_CHECK: '1', FLOW_TOWER_HOME: home },
    stdio: 'ignore',
  });
}

function parseArgs(args: string[]): Options {
  const opts: Options = { target: '', level: 2 };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const next = () => args[++i];
    if (a === '--level') opts.level = Number(next()) as Options['level'];
    else if (a === '--out') opts.out = next();
    else if (a === '--port') opts.port = Number(next());
    else if (a === '--pdf') continue;
    else if (!opts.target) opts.target = a;
    else throw new Error(`unexpected argument: ${a}`);
  }
  if (!opts.target) throw new Error('usage: flow-tower export <tower file | dir> --pdf [--level 1|2|3|4] [--out <file.pdf>] [--port N]');
  if (![1, 2, 3, 4].includes(opts.level)) throw new Error('--level must be 1, 2, 3 or 4');
  return opts;
}

/** One export run: returns the exit code. The server and browser are always closed, even on error. */
async function run(opts: Options, signal: AbortSignal): Promise<number> {
  const target = resolve(opts.target);
  if (!existsSync(target)) { console.error(`not found: ${target}`); return 1; }
  const home = mkdtempSync(join(tmpdir(), 'flow-tower-export-'));
  const port = opts.port ?? await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = startServer(target, port, home);
  // Declared before the try so the finally can close it; the launch itself sits inside the try, so a throw
  // there still stops the server and removes the temp home.
  let browser: Browser | null = null;
  try {
    const { chromium } = await import('@playwright/test');
    browser = await launchChromium((options) => chromium.launch(options));
    if (!browser) { console.error(INSTALL_HINT); return 1; }
    await waitForServer(base, PAGE_TIMEOUT_MS, signal);
    const { workspace } = await loadLibrary([target]);
    // The tower the document prints: the first project, which is the root tower the server lists first.
    const towerId = workspace.projects[0];
    if (!towerId) throw new Error(`no tower found in ${target}`);
    const page = await browser.newPage();
    // A library is addressed as `doc=library`: the page builds every project, so the URL names no single tower.
    const doc = opts.level === 4 ? 'library' : towerId;
    const facts = workspaceFactsOf(workspace, towerId, opts.level);
    const { bytes, dom, results, failed } = await printDocument(
      page,
      `${base}/?doc=${encodeURIComponent(doc)}&level=${opts.level}`,
      facts,
      PAGE_TIMEOUT_MS,
    );
    if (signal.aborted) return 130;

    const out = resolve(opts.out ?? `${slug(towerId.split('/').pop()!.replace(/\.tower\.yaml$/, ''))}-level${opts.level}.pdf`);
    if (failed.length) {
      console.error(`export refused: ${failed.length} of ${results.length} checks failed; no file written`);
      for (const f of failed) console.error(`  ✗ ${f.name}: ${f.detail}`);
      return 1;
    }
    // The PDF is written to a temp file first: only a file that passes every check reaches the final name.
    const tmp = join(home, 'document.pdf');
    writeFileSync(tmp, bytes);
    copyFileSync(tmp, out);
    const kb = (statSync(out).size / 1024).toFixed(0);
    const cov = coverage(dom, facts);
    console.log(`towers ${cov.towers[0]}/${cov.towers[1]}, files ${cov.files[0]}/${cov.files[1]}`);
    console.log(`wrote ${out}: ${pageCount(bytes)} pages, ${kb} KB, checks: ${results.length}/${results.length} passed`);
    return 0;
  } finally {
    await browser?.close();
    server.kill();
    rmSync(home, { recursive: true, force: true });
  }
}

/** The entry point: the parsed arguments, the run, and a Ctrl-C that stops the server before exiting. */
export async function main(args = argv.slice(2)): Promise<void> {
  let opts: Options;
  try { opts = parseArgs(args); } catch (err) { console.error((err as Error).message); exit(1); }
  // Ctrl-C aborts the run: its finally closes the browser and kills the server before the process exits.
  const ctrl = new AbortController();
  process.on('SIGINT', () => ctrl.abort());
  try {
    const code = await run(opts, ctrl.signal);
    exit(ctrl.signal.aborted ? 130 : code);
  } catch (err) {
    console.error(`export failed: ${(err as Error).message}`);
    exit(1);
  }
}

if (isMainModule(import.meta.url)) void main();
