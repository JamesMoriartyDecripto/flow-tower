import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cacheDirFor, installedAssets, serveConfig, viewerAssets } from '../bin/vite-config.js';
import { installedFromEnv, isViewerRequest } from '../src/server/viewer-assets';

/**
 * An installed copy keeps the package and its dependencies side by side under node_modules (#11): the
 * fake layout below is that shape, with a sibling katex-evil that must never be served.
 */
const root = mkdtempSync(join(tmpdir(), 'flow-tower-installed-'));
const nodeModules = join(root, 'node_modules');
const pkgRoot = join(nodeModules, 'flow-tower');
const ASSET_PACKAGES = ['@fontsource/jetbrains-mono', '@fontsource/orbitron', '@fontsource/rajdhani', 'katex'];

function writePackage(dir: string, name: string, version: string) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version }));
}

beforeAll(() => {
  writePackage(pkgRoot, 'flow-tower', '0.9.1');
  writeFileSync(join(pkgRoot, 'vite.config.ts'), 'export default {};\n');
  for (const name of [...ASSET_PACKAGES, 'katex-evil']) writePackage(join(nodeModules, name), name, '1.0.0');
  symlinkSync(resolve('node_modules', 'vite'), join(nodeModules, 'vite'), 'dir');
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('installedAssets (#11: the style sheets and fonts beside an installed package)', () => {
  it('lists the real folders of the asset packages, found from the package root', () => {
    expect(installedAssets(pkgRoot)).toEqual(ASSET_PACKAGES.map((name) => join(nodeModules, name)));
  });

  it('leaves out an asset package that is missing', () => {
    const lonely = mkdtempSync(join(tmpdir(), 'flow-tower-lonely-'));
    try {
      const lonelyPkg = join(lonely, 'node_modules', 'flow-tower');
      writePackage(lonelyPkg, 'flow-tower', '0.9.1');
      writePackage(join(lonely, 'node_modules', 'katex'), 'katex', '1.0.0');
      expect(installedAssets(lonelyPkg)).toEqual([join(lonely, 'node_modules', 'katex')]);
    } finally {
      rmSync(lonely, { recursive: true, force: true });
    }
  });

  it('lists none for a checkout', () => {
    expect(installedAssets(join(root, 'checkout', 'flow-tower'))).toEqual([]);
  });
});

describe('viewerAssets (#11: the files the viewer may read)', () => {
  it('gives the asset folders and the cache folder for an installed copy', () => {
    const cacheDir = join(root, 'cache', 'port-5317');
    expect(viewerAssets(pkgRoot, cacheDir)).toEqual({
      assets: ASSET_PACKAGES.map((name) => join(nodeModules, name)),
      cacheDir,
      viteClient: expect.stringMatching(/vite[\\/]dist[\\/]client$/),
    });
  });

  it('gives no cache folder for a checkout', () => {
    const checkout = join(root, 'checkout', 'flow-tower');
    expect(viewerAssets(checkout, join(checkout, 'node_modules', '.vite', 'port-5317'))).toEqual({ assets: [] });
  });
});

describe('serveConfig with an installed copy', () => {
  it('allows the package, Vite\'s client and the asset folders, and nothing else beside them', { timeout: 30_000 }, async () => {
    const cacheDir = join(root, 'cache', 'port-5317');
    const config = await serveConfig(pkgRoot, { root: pkgRoot, cacheDir, server: { port: 5317 } });
    const allow = config.server?.fs?.allow as string[];

    expect(config.configFile).toBe(false);
    expect(allow).toEqual(expect.arrayContaining([pkgRoot, cacheDir, ...ASSET_PACKAGES.map((name) => join(nodeModules, name))]));
    expect(allow.some((p) => p.endsWith(join('vite', 'dist', 'client')))).toBe(true);
    expect(allow.some((p) => p.includes('katex-evil'))).toBe(false);
  });

  it('keeps Vite\'s default allow list for a checkout', { timeout: 30_000 }, async () => {
    const config = await serveConfig(resolve('.'), { server: { port: 5999 } });
    expect(config.server?.fs?.allow).toBeUndefined();
  });
});

describe('cacheDirFor (#11: a cache the user can write to)', () => {
  it('uses the package folder while the package can be written to', () => {
    expect(cacheDirFor(pkgRoot, 5317, {})).toBe(join(pkgRoot, 'node_modules', '.vite', 'port-5317'));
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('moves to the user cache folder when the package is read-only', () => {
    const readOnly = join(root, 'readonly', 'flow-tower');
    writePackage(readOnly, 'flow-tower', '0.9.1');
    chmodSync(readOnly, 0o555);
    try {
      expect(cacheDirFor(readOnly, 5317, { XDG_CACHE_HOME: join(root, 'xdg') })).toBe(join(root, 'xdg', 'flow-tower', 'vite', '0.9.1', 'port-5317'));
    } finally {
      chmodSync(readOnly, 0o755);
    }
  });
});

describe('isViewerRequest with the installed folders (#11)', () => {
  const installed = {
    assets: ['/opt/flow/node_modules/katex', '/opt/flow/node_modules/@fontsource/orbitron'],
    cacheDir: '/var/cache/flow-tower/vite/0.9.1/port-5317',
    viteClient: '/opt/flow/node_modules/vite/dist/client',
  };

  it.each([
    ['/@fs/opt/flow/node_modules/katex/dist/katex.min.css'],
    ['/@fs/opt/flow/node_modules/@fontsource/orbitron/files/orbitron-latin-600-normal.woff2?url'],
    ['/@fs/var/cache/flow-tower/vite/0.9.1/port-5317/deps/react.js?v=bb39b553'],
    ['/@fs/var/cache/flow-tower/vite/0.9.1/port-5317/deps/react.js.map'],
    ['/@fs/opt/flow/node_modules/vite/dist/client/env.mjs'],
    ['/@fs/opt/flow/node_modules/vite/dist/client/client.mjs'],
  ])('allows %s', (url) => {
    expect(isViewerRequest(url, installed)).toBe(true);
  });

  it('allows a style sheet of a Windows folder, with forward slashes', () => {
    const windows = { assets: ['C:\\flow\\node_modules\\katex'] };
    expect(isViewerRequest('/@fs/C:/flow/node_modules/katex/katex.css', windows)).toBe(true);
  });

  it.each([
    ['/@fs/opt/flow/node_modules/katex-evil/x.css'],
    ['/@fs/opt/flow/node_modules/katex/../../../etc/passwd.css'],
    ['/@fs/opt/flow/node_modules/katex/dist/katex.js'],
    ['/@fs/var/cache/flow-tower/vite/0.9.1/port-5317/_metadata.json'],
    ['/@fs/var/cache/flow-tower/vite/0.9.1/port-5317/deps/_metadata.json'],
    ['/@fs/opt/flow/node_modules/vite/dist/client/x.css'],
    ['/@fs/opt/flow/node_modules/vite/dist/client/sub/x.mjs'],
    ['/@fs/opt/flow/node_modules/vite/package.json'],
    ['/@fs/opt/flow/node_modules/vite/dist/node/cli.js'],
    ['/@fs/opt/flow/node_modules/vite/dist/client/env.mjs?raw'],
    ['/@fs/opt/flow/node_modules/katex/x.css?raw'],
  ])('refuses %s', (url) => {
    expect(isViewerRequest(url, installed)).toBe(false);
  });

  it('refuses the same folder when no installed folders are given', () => {
    expect(isViewerRequest('/@fs/opt/flow/node_modules/katex/dist/katex.min.css')).toBe(false);
    expect(isViewerRequest('/@fs/opt/flow/node_modules/vite/dist/client/env.mjs')).toBe(false);
  });

  it('refuses the dependency cache of a checkout, as the CLI writes it', () => {
    const checkout = join(root, 'checkout', 'flow-tower');
    const cacheDir = join(checkout, 'node_modules', '.vite', 'port-5317');
    const env = { FLOW_TOWER_INSTALLED_ASSETS: JSON.stringify(viewerAssets(checkout, cacheDir)) };
    expect(isViewerRequest(`/@fs${cacheDir}/deps/react.js`, installedFromEnv(env))).toBe(false);
    expect(isViewerRequest(`/@fs${join(checkout, 'node_modules', 'vite', 'dist', 'client', 'env.mjs')}`, installedFromEnv(env))).toBe(false);
  });

  it('reads no installed folders from an unreadable value', () => {
    expect(installedFromEnv({ FLOW_TOWER_INSTALLED_ASSETS: '{not json' })).toEqual({ assets: [] });
    expect(isViewerRequest('/@fs/opt/flow/node_modules/katex/dist/katex.min.css', installedFromEnv({ FLOW_TOWER_INSTALLED_ASSETS: '{not json' }))).toBe(false);
  });
});
