import { join } from 'node:path';

/** True when the package root sits under a node_modules folder: an installed copy, not a checkout. */
export function isInstalled(pkgRoot) {
  return pkgRoot.split(/[\\/]/).includes('node_modules');
}

/** True when the package root sits under npx's temporary `_npx` folder, which npm may delete at any time. */
export function isNpxCopy(pkgRoot) {
  return pkgRoot.split(/[\\/]/).includes('_npx');
}

/** The node arguments that run the CLI script `name` (no extension): compiled lib/ when installed, else the TypeScript source. */
export function tsScript(pkgRoot, name) {
  if (isInstalled(pkgRoot)) return [join(pkgRoot, 'lib', 'cli', `${name}.js`)];
  return ['--experimental-strip-types', '--no-warnings', join(pkgRoot, 'src', 'cli', `${name}.ts`)];
}
