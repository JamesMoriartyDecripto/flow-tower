// Local files a source file imports, for the reviewer's context pack. Pure: the caller passes the tracked paths.
import { posix } from 'node:path';

const RELATIVE_IMPORT = /\b(?:from|import|require)\s*\(?\s*(['"])(\.\.?\/[^'"]+)\1/g;
const EXTENSIONS = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.cjs'];
const JS_EXTENSION = /\.(?:mjs|js|jsx)$/;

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
  for (const [, , specifier] of text.matchAll(RELATIVE_IMPORT)) {
    const hit = candidates(posix.join(posix.dirname(rel), specifier)).find((path) => tracked.has(path));
    if (hit) found.add(hit);
  }
  return [...found];
}
