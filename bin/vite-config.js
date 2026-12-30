import { accessSync, constants, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isInstalled } from './ts-script.js';

/** The style-sheet and font packages the app loads (src/app), which an installed copy keeps beside the package. */
const INSTALLED_ASSET_PACKAGES = ['@fontsource/jetbrains-mono', '@fontsource/orbitron', '@fontsource/rajdhani', 'katex'];

/** The real folders of the style-sheet and font packages the app loads, for an installed copy; none in a checkout. */
export function installedAssets(pkgRoot) {
  if (!isInstalled(pkgRoot)) return [];
  const requireFromPkg = createRequire(join(pkgRoot, 'package.json'));
  return INSTALLED_ASSET_PACKAGES.flatMap((name) => {
    try { return [dirname(requireFromPkg.resolve(`${name}/package.json`))]; } catch { return []; }
  });
}

/** What the viewer may read from disk: the asset folders and the dependency cache for an installed copy, nothing in a checkout. */
function viteClientFolder(pkgRoot) {
  return join(dirname(createRequire(join(pkgRoot, 'package.json')).resolve('vite/package.json')), 'dist', 'client');
}

/** What the viewer may read from disk: the asset folders, the dependency cache and Vite's client folder for an installed copy, nothing in a checkout. */
export function viewerAssets(pkgRoot, cacheDir) {
  if (!isInstalled(pkgRoot)) return { assets: [] };
  return { assets: installedAssets(pkgRoot), cacheDir, viteClient: viteClientFolder(pkgRoot) };
}

function writable(dir) {
  try { accessSync(dir, constants.W_OK); return true; } catch { return false; }
}

/** Vite's dependency cache for this port: in the package when it can be written to, else under the user's cache folder. */
export function cacheDirFor(pkgRoot, port, env) {
  const local = join(pkgRoot, 'node_modules', '.vite', `port-${port}`);
  if (writable(pkgRoot)) return local;
  const version = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')).version;
  return join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'flow-tower', 'vite', version, `port-${port}`);
}

/**
 * The Vite config for the CLI server, loaded once and passed inline (#99).
 *
 * Why: when a file that vite.config.ts imports changes, Vite restarts the dev server in-process, and each
 * restart leaked the previous server (Vite #23493; the native resolve callbacks behind it are Rolldown
 * #10887, still open). Passing the config as an object with configFile: false leaves Vite no config
 * dependencies to watch.
 *
 * Effect: edits to the server's own source (src/server, src/core) never restart it. Restart the server by
 * hand to run new server code. Revisit when Rolldown #10887 ships.
 */
export async function serveConfig(pkgRoot, overrides) {
  // Vite is loaded here, not at the top of the CLI: `emit` runs on every hook call and must not pay for it.
  const { loadConfigFromFile, mergeConfig } = await import('vite');
  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, join(pkgRoot, 'vite.config.ts'), pkgRoot, 'warn');
  const config = mergeConfig(loaded.config, overrides);
  const assets = installedAssets(pkgRoot);
  if (!assets.length) return { ...config, configFile: false };
  const allow = [pkgRoot, viteClientFolder(pkgRoot), overrides.cacheDir, ...assets];
  return { ...mergeConfig(config, { server: { fs: { allow } } }), configFile: false };
}
