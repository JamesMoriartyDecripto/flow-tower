import { describe, expect, it } from 'vitest';
import { localImports } from '../tools/squad/pack-context.mjs';

describe('localImports', () => {
  it('finds a local import written without its extension', () => {
    const tracked = new Set(['src/app.ts', 'src/util.ts']);
    expect(localImports('src/app.ts', "import { x } from './util';\n", tracked)).toEqual(['src/util.ts']);
  });

  it('finds a folder import through its index file', () => {
    const tracked = new Set(['src/app.ts', 'src/lib/index.ts']);
    expect(localImports('src/app.ts', 'export * from "./lib";\n', tracked)).toEqual(['src/lib/index.ts']);
  });

  it('resolves a parent-folder import against the importing file', () => {
    const tracked = new Set(['src/cli/a.ts', 'src/core/secrets.ts']);
    expect(localImports('src/cli/a.ts', "import { k } from '../core/secrets.ts';\n", tracked)).toEqual(['src/core/secrets.ts']);
  });

  it('ignores a package name and a node built-in', () => {
    const tracked = new Set(['src/app.ts']);
    expect(localImports('src/app.ts', "import { it } from 'vitest';\nconst fs = require('node:fs');\n", tracked)).toEqual([]);
  });

  it('lists a file once when several imports name it', () => {
    const tracked = new Set(['src/app.ts', 'src/b.ts']);
    const text = "import './b';\nconst b = await import('./b');\nconst c = require(\"./b\");\n";
    expect(localImports('src/app.ts', text, tracked)).toEqual(['src/b.ts']);
  });
});
