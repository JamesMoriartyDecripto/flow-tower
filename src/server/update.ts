import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { env } from 'node:process';
import { fileURLToPath } from 'node:url';
import { shellPath } from '../../bin/cli-name.js';
import { isNpxCopy } from '../../bin/ts-script.js';

/**
 * Update notice: is a newer release of Flow Tower on GitHub? The only outbound call Flow Tower makes,
 * so it is cheap and quiet: once a day (cached), 1.5 s timeout, silent on any failure, and off with
 * --no-update-check, FLOW_TOWER_NO_UPDATE_CHECK=1 or in CI.
 */

export const RELEASES_API = 'https://api.github.com/repos/JamesMoriartyDecripto/flow-tower/releases/latest';
const DAY = 24 * 60 * 60 * 1000;
const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// A git checkout updates with git; anything else (a package install) points to the release page.
// The path is quoted when it has a space or shell metacharacter, so the pasted command stays one word.
export const updateCommand = (root: string): string => `cd ${shellPath(root)} && git pull && npm install`;
const GLOBAL_UPDATE = 'npm install -g flow-tower@latest';

export type UpdateKind = 'clone' | 'npx' | 'project' | 'global' | 'unknown';

export interface UpdatePlan {
  kind: UpdateKind;
  /** The text printed for this copy: absent when Flow Tower cannot tell how it was installed. */
  shown?: string;
  /** The command the package root runs: present only for a checkout (pulls) and a global install (reinstalls). */
  run?: string;
}

const LOCK_ADDS: [lock: string, add: string][] = [
  ['pnpm-lock.yaml', 'pnpm add'],
  ['yarn.lock', 'yarn add'],
  ['bun.lock', 'bun add'],
  ['bun.lockb', 'bun add'],
];
const BEFORE_NODE_MODULES = /^(.*?)[\\/]node_modules(?:[\\/]|$)/;

/**
 * How a copy at `root` updates. The folder that holds its first node_modules is the project when it has a
 * package.json; a global install sits in npm's prefix, beside npm's own flow-tower command.
 */
export function updatePlan(root: string): UpdatePlan {
  if (existsSync(join(root, '.git'))) return { kind: 'clone', shown: updateCommand(root), run: 'git pull && npm install' };
  if (isNpxCopy(root)) return { kind: 'npx', shown: 'npx flow-tower@latest' };
  const folder = BEFORE_NODE_MODULES.exec(root)?.[1];
  if (folder === undefined) return { kind: 'unknown' };
  if (existsSync(join(folder, 'package.json'))) {
    const add = LOCK_ADDS.find(([lock]) => existsSync(join(folder, lock)))?.[1] ?? 'npm install';
    return { kind: 'project', shown: `cd ${shellPath(folder)} && ${add} flow-tower@latest` };
  }
  const npmCommand = npmLinkTo(folder, root) || npmCmdNamesCli(folder);
  if (root === join(folder, 'node_modules', 'flow-tower') && npmCommand) return { kind: 'global', shown: GLOBAL_UPDATE, run: GLOBAL_UPDATE };
  return { kind: 'unknown' };
}

function npmCmdNamesCli(folder: string): boolean {
  try {
    return readFileSync(join(folder, 'flow-tower.cmd'), 'utf8').includes('node_modules\\flow-tower\\bin\\flow-tower.js');
  } catch {
    return false;
  }
}

/** True when npm's `flow-tower` command beside `folder` is a link to the CLI of the copy at `root`. */
function npmLinkTo(folder: string, root: string): boolean {
  try {
    return realpathSync(join(folder, '..', 'bin', 'flow-tower')) === realpathSync(join(root, 'bin', 'flow-tower.js'));
  } catch {
    return false;
  }
}

/**
 * The update command for a copy at `root` when this copy can update itself; a copy inside a project or an npx run has none.
 */
export function packageUpdateCommand(root: string): string | undefined {
  const plan = updatePlan(root);
  return plan.run ? plan.shown : undefined;
}
export const UPDATE_COMMAND = packageUpdateCommand(PKG_ROOT);

export interface UpdateInfo {
  current: string;
  latest?: string;
  url?: string;
  newer: boolean;
  /** When the answer was obtained (cache write time or the fresh check), in ms since the epoch. */
  checkedAt?: number;
  /** Set only for a forced check that failed: why the user's "check now" saw nothing new. */
  error?: 'offline' | 'unavailable';
}

/** The version payload: everything except the update command, which embeds this checkout's path. */
export function versionPayload(update: UpdateInfo, remote: boolean): Record<string, unknown> {
  return remote ? { ...update } : { ...update, command: UPDATE_COMMAND };
}

interface Cache { checkedAt: number; latest: string; url: string }

export const updateCheckDisabled = (e: Record<string, string | undefined> = env) =>
  !!(e.FLOW_TOWER_NO_UPDATE_CHECK && e.FLOW_TOWER_NO_UPDATE_CHECK !== '0') || !!e.CI;

export const defaultCacheFile = () => join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'flow-tower', 'update-check.json');

/** "v1.2.3" / "1.2.3" → [1, 2, 3]; anything else (pre-releases included) → undefined. */
function parse(v: string): number[] | undefined {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? m.slice(1).map(Number) : undefined;
}

export function isNewer(latest: string, current: string): boolean {
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

function readCache(file: string): Cache | undefined {
  try {
    const c = JSON.parse(readFileSync(file, 'utf8')) as Cache;
    return typeof c.checkedAt === 'number' && typeof c.latest === 'string' && typeof c.url === 'string' ? c : undefined;
  } catch {
    return undefined;
  }
}

export async function checkForUpdate({
  current, cacheFile = defaultCacheFile(), fetchImpl = fetch, now = Date.now(), force = false,
}: { current: string; cacheFile?: string; fetchImpl?: typeof fetch; now?: number; force?: boolean }): Promise<UpdateInfo> {
  const result = (c?: Cache, error?: UpdateInfo['error']): UpdateInfo => (c
    ? { current, latest: c.latest, url: c.url, newer: isNewer(c.latest, current), checkedAt: c.checkedAt, ...(error ? { error } : {}) }
    : { current, newer: false, ...(error ? { error } : {}) });
  // A cache older than the running version was written before an update (#71): it knows nothing about
  // releases since, so it is neither fresh nor a fallback.
  const read = readCache(cacheFile);
  const cached = read && !isNewer(current, read.latest) ? read : undefined;
  // A forced check ignores the freshness window: the user asked explicitly, so ask GitHub again.
  if (!force && cached && now - cached.checkedAt < DAY) return result(cached);
  try {
    const res = await fetchImpl(RELEASES_API, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'flow-tower' },
      signal: AbortSignal.timeout(1500),
    });
    // A non-OK answer (rate limit, 404) is a reachable service saying no: the reason differs from offline.
    if (!res.ok) return result(cached, force ? 'unavailable' : undefined);
    const body = (await res.json()) as { tag_name?: unknown; html_url?: unknown };
    if (typeof body.tag_name !== 'string' || typeof body.html_url !== 'string') return result(cached, force ? 'unavailable' : undefined);
    const fresh: Cache = { checkedAt: now, latest: body.tag_name, url: body.html_url };
    try {
      mkdirSync(dirname(cacheFile), { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(fresh));
    } catch { /* read-only home: just check again next time */ }
    return result(fresh);
  } catch {
    // Offline, timeout, DNS failure: a forced check reports it; a quiet one stays silent as before.
    return result(cached, force ? 'offline' : undefined);
  }
}
