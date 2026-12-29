import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localImports } from '../tools/squad/pack-context.mjs';

const script = fileURLToPath(new URL('../tools/squad/pack.mjs', import.meta.url));
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd, encoding: 'utf8' });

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

describe('squad pack --context (#559)', () => {
  let repo: string;
  let briefFile: string;
  let outside: string;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'squad-context-'));
    outside = mkdtempSync(join(tmpdir(), 'squad-outside-'));
    briefFile = join(repo, 'brief.md');
    git(repo, 'init', '-q', '-b', 'main');
    mkdirSync(join(repo, 'src'));
    mkdirSync(join(repo, 'docs'));
    writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
    writeFileSync(join(repo, 'src', 'dep.ts'), "import { deep } from './deep';\nexport const d = deep;\n");
    writeFileSync(join(repo, 'src', 'deep.ts'), 'export const deep = 1;\n');
    writeFileSync(join(repo, '.env.example'), 'TOKEN=\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    git(repo, 'checkout', '-q', '-b', 'feat');
    writeFileSync(briefFile, 'Make a bigger.\n');
  });
  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const run = (args: string[]) => spawnSync(process.execPath, [script, ...args, '--repo', repo, '--base', 'main', '--brief', briefFile, '--role', 'reviewer', '--issue', '559'], { encoding: 'utf8', timeout: 20_000 });

  it('carries the whole change in full, plus the unchanged file it imports and not the one that file imports', { timeout: 20000 }, () => {
    writeFileSync(join(repo, 'src', 'a.ts'), "import { d } from './dep.js';\nexport const a = d;\n");
    writeFileSync(join(repo, 'docs', 'b.md'), 'Notes.\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'change');
    const r = run(['--context']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('+export const a = d;');
    expect(r.stdout).toContain('+Notes.');
    expect(r.stdout).toContain('### src/a.ts');
    expect(r.stdout).toContain('### docs/b.md');
    expect(r.stdout).toContain('### src/dep.ts');
    expect(r.stdout).toMatch(/\s1\timport \{ deep \} from '.\/deep';/);
    expect(r.stdout).not.toContain('### src/deep.ts');
    expect(r.stdout).not.toContain('Tests are not included');
    expect(r.stdout).toContain('-- (the whole change)).');
  });

  it('skips a changed link out of the repo, a secret-looking changed file and an untracked import, without an error', { timeout: 20000 }, () => {
    const secret = join(outside, 'secret.txt');
    writeFileSync(secret, 'OUTSIDE_SECRET\n');
    symlinkSync(secret, join(repo, 'src', 'link.ts'));
    writeFileSync(join(repo, 'src', 'new.ts'), 'export const n = 5;\n');
    writeFileSync(join(repo, 'src', 'a.ts'), "import { n } from './new';\nexport const a = n;\n");
    writeFileSync(join(repo, '.env.example'), 'SECRET_VALUE=zzz\n');
    git(repo, 'add', 'src/a.ts', 'src/link.ts', '.env.example');
    git(repo, 'commit', '-q', '-m', 'change');
    const r = run(['--context']);
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('OUTSIDE_SECRET');
    expect(r.stdout).not.toContain('SECRET_VALUE');
    expect(r.stdout).not.toContain('export const n = 5;');
    expect(r.stdout).toContain('### src/a.ts');
  });
});
