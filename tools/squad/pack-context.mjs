// Local files a source file imports, for the reviewer's context pack. Pure: the caller passes the tracked paths.
import { posix } from 'node:path';

// `from '…'`, `import '…'`, `import('…')` and `require('…')`, with a relative specifier only.
const SPECIFIER = /\b(?:from|import|require)\s*\(?\s*(['"])(\.\.?\/[^'"]+)\1/g;
const EXTENSIONS = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.cjs'];
const JS_EXTENSION = /\.(?:mjs|js|jsx)$/;

// The paths a specifier may name, in the order they are tried: exact, with an extension, the TypeScript twin, then an index.
function candidates(path) {
  const stem = path.replace(JS_EXTENSION, '');
  const twins = JS_EXTENSION.test(path) ? ['.ts', '.tsx', '.mts'].map((ext) => stem + ext) : [];
  return [path, ...EXTENSIONS.map((ext) => path + ext), ...twins, ...EXTENSIONS.map((ext) => `${path}/index${ext}`)];
}

/**
 * The tracked paths that the relative imports of `text` (the file `rel`, from the repo root with `/`) name, each once,
 * in order of appearance. An import that names no tracked file, such as a package, is left out.
 */
export function localImports(rel, text, tracked) {
  const found = new Set();
  for (const [, , specifier] of text.matchAll(SPECIFIER)) {
    const hit = candidates(posix.join(posix.dirname(rel), specifier)).find((path) => tracked.has(path));
    if (hit) found.add(hit);
  }
  return [...found];
}
