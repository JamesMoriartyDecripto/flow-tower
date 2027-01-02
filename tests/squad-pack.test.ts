import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../tools/squad/pack.mjs', import.meta.url));
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd, encoding: 'utf8' });

let repo: string;
let briefFile: string;

// A base commit on main, then a change on top: the diff is what pack.mjs must carry.
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'squad-pack-'));
  briefFile = join(repo, 'brief.md');
  git(repo, 'init', '-q', '-b', 'main');
  mkdirSync(join(repo, 'src'));
  writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'checkout', '-q', '-b', 'feat');
  writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 2;\nexport const b = 3;\n');
  git(repo, 'commit', '-qam', 'change');
  writeFileSync(briefFile, 'Make a bigger.\n');
});
afterEach(() => { rmSync(repo, { recursive: true, force: true }); });

const run = (args: string[]) => spawnSync(process.execPath, [script, ...args, '--repo', repo, '--base', 'main', '--brief', briefFile], { encoding: 'utf8', timeout: 20_000 });

describe('squad pack (#169)', () => {
  it('carries the diff, the brief and the files with line numbers for a reviewer', () => {
    const r = run(['--role', 'reviewer', '--issue', '169', '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    const out = r.stdout;
    expect(out).toContain('# 169 reviewer review');
    expect(out).toContain('read-only review');
    expect(out).toContain('Focus: correctness bugs');
    expect(out).toContain('"severity":"critical|high|medium|low"');
    expect(out).toContain('Make a bigger.');
    expect(out).toContain('+export const b = 3;');
    expect(out).toContain('Tests are not included');
    expect(out).toContain('### src/a.ts');
    expect(out).toMatch(/\s1\texport const a = 2;/);
    expect(out).toMatch(/\s2\texport const b = 3;/);
    expect(r.stderr).toBe('');
  });

  it('diffs against the merge base, so a base that moved on is not shown as reverted (#452)', () => {
    git(repo, 'checkout', '-q', 'main');
    writeFileSync(join(repo, 'src', 'later.ts'), 'export const later = 1;\n');
    git(repo, 'add', 'src/later.ts');
    git(repo, 'commit', '-q', '-m', 'later');
    git(repo, 'checkout', '-q', 'feat');
    const base = git(repo, 'rev-parse', 'main~1').trim();
    const r = run(['--role', 'reviewer', '--issue', '452']);
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('later');
    expect(r.stdout).toContain(`Merge base: ${base}`);
    expect(r.stdout).toContain('export const b = 3;');
  });

  it('uses origin/main when the local main is behind it, so merged pull requests stay out (#554)', () => {
    const base = git(repo, 'rev-parse', 'main').trim();
    git(repo, 'checkout', '-q', '--detach', 'main');
    writeFileSync(join(repo, 'src', 'merged.ts'), 'export const merged = 1;\n');
    git(repo, 'add', 'src/merged.ts');
    git(repo, 'commit', '-q', '-m', 'merged');
    const originSha = git(repo, 'rev-parse', 'HEAD').trim();
    git(repo, 'update-ref', 'refs/remotes/origin/main', originSha);
    git(repo, 'checkout', '-q', '-B', 'feat', originSha);
    writeFileSync(join(repo, 'src', 'own.ts'), 'export const own = 1;\n');
    git(repo, 'add', 'src/own.ts');
    git(repo, 'commit', '-q', '-m', 'own');
    const r = run(['--role', 'reviewer', '--issue', '554']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`Merge base: ${originSha}`);
    expect(r.stdout).toContain('(merge base of origin/main and HEAD)');
    expect(r.stdout).not.toContain(`Merge base: ${base}`);
    expect(r.stdout).toContain('+++ b/src/own.ts');
    expect(r.stdout).not.toContain('src/merged.ts');
    expect(r.stderr).toBe('main is behind origin/main: using origin/main\n');
  });

  it('keeps the local base when origin/main is at the same commit (#554)', () => {
    const sha = git(repo, 'rev-parse', 'main').trim();
    git(repo, 'update-ref', 'refs/remotes/origin/main', sha);
    const r = run(['--role', 'reviewer', '--issue', '554']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`Merge base: ${sha}`);
    expect(r.stderr).toBe('');
  });

  it('keeps the local base when it has commits origin/main does not have (#554)', () => {
    const base = git(repo, 'rev-parse', 'main').trim();
    git(repo, 'checkout', '-q', 'main');
    writeFileSync(join(repo, 'src', 'local.ts'), 'export const local = 1;\n');
    git(repo, 'add', 'src/local.ts');
    git(repo, 'commit', '-q', '-m', 'local');
    const localSha = git(repo, 'rev-parse', 'main').trim();
    git(repo, 'update-ref', 'refs/remotes/origin/main', base);
    git(repo, 'checkout', '-q', '-B', 'feat', localSha);
    writeFileSync(join(repo, 'src', 'own.ts'), 'export const own = 1;\n');
    git(repo, 'add', 'src/own.ts');
    git(repo, 'commit', '-q', '-m', 'own');
    const r = run(['--role', 'reviewer', '--issue', '554']);
    expect(r.status).toBe(0);
    expect(localSha).not.toBe(base);
    expect(r.stdout).toContain(`Merge base: ${localSha}`);
    expect(r.stdout).not.toContain('src/local.ts');
    expect(r.stderr).toBe('');
  });

  it('writes a/ and b/ headers without color whatever the git config (#478)', { timeout: 20000 }, () => {
    git(repo, 'config', 'diff.mnemonicprefix', 'true');
    git(repo, 'config', 'diff.noprefix', 'true');
    git(repo, 'config', 'color.ui', 'always');
    const r = run(['--role', 'reviewer', '--issue', '478']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('diff --git a/src/a.ts b/src/a.ts');
    expect(r.stdout).toContain('--- a/src/a.ts');
    expect(r.stdout).toContain('+++ b/src/a.ts');
    expect(r.stdout).not.toContain('\x1b');
  });

  it('gives the lead judge the brief, the whole diff and the named files, with no review frame', () => {
    mkdirSync(join(repo, 'tests'));
    writeFileSync(join(repo, 'tests', 'a.test.ts'), 'it(\'a\', () => {});\n');
    git(repo, 'add', 'tests/a.test.ts');
    git(repo, 'commit', '-q', '-m', 'test');
    const r = run(['--role', 'lead-judge', '--issue', '559', '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout.startsWith('Make a bigger.\n')).toBe(true);
    expect(r.stdout).toContain('+export const b = 3;');
    expect(r.stdout).toContain('tests/a.test.ts');
    expect(r.stdout).toMatch(/### src\/a\.ts[\s\S]*\s1\texport const a = 2;/);
    expect(r.stdout).not.toContain('### tests/a.test.ts');
    expect(r.stdout).not.toContain('Focus:');
    expect(r.stdout).not.toContain('"verdict"');
    expect(r.stdout).not.toContain('Reviewed commit:');
  });

  it('with --files-only the lead judge gets the brief and the files, and no diff', () => {
    const r = run(['--role', 'lead-judge', '--issue', '559', '--files', 'src/a.ts', '--files-only']);
    expect(r.status).toBe(0);
    expect(r.stdout.startsWith('Make a bigger.\n')).toBe(true);
    expect(r.stdout).toMatch(/### src\/a\.ts[\s\S]*\s1\texport const a = 2;/);
    expect(r.stdout).not.toContain('## Diff');
    expect(r.stdout).not.toContain('+export const b = 3;');
  });

  it('refuses --files-only for a reviewer, printing the usage', () => {
    const r = run(['--role', 'reviewer', '--issue', '559', '--files', 'src/a.ts', '--files-only']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('usage: node tools/squad/pack.mjs');
  });

  it('refuses the lead judge with no --brief, printing the usage', () => {
    const r = spawnSync(process.execPath, [script, '--role', 'lead-judge', '--issue', '559', '--repo', repo, '--base', 'main'], { encoding: 'utf8', timeout: 20_000 });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('usage: node tools/squad/pack.mjs');
  });

  it('asks for severities for a security review', () => {
    const r = run(['--role', 'security', '--issue', '169']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Focus: who can mint or use a credential');
    expect(r.stdout).toContain('"severity":"critical|high|medium|low"');
  });

  it('cuts the diff with a marker and warns when over --max-kb', () => {
    const big = Array.from({ length: 3000 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
    writeFileSync(join(repo, 'src', 'a.ts'), big);
    git(repo, 'commit', '-qam', 'big');
    const r = run(['--role', 'reviewer', '--issue', '169', '--max-kb', '1', '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/\[… cut \d+ KB\]/);
    expect(r.stdout).not.toContain('### src/a.ts');
    expect(r.stderr).toContain('trimmed to fit');
  });

  it('refuses a base with no common commit', () => {
    git(repo, 'checkout', '-q', '--orphan', 'other');
    writeFileSync(join(repo, 'other.txt'), 'unrelated\n');
    git(repo, 'add', 'other.txt');
    git(repo, 'commit', '-q', '-m', 'orphan');
    git(repo, 'checkout', '-q', 'feat');
    const r = spawnSync(process.execPath, [script, '--role', 'reviewer', '--issue', '169', '--repo', repo, '--base', 'other', '--brief', briefFile], { encoding: 'utf8', timeout: 20_000 });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('base has no common commit with HEAD: other');
  });

  it('refuses a non-numeric --issue and a base that is not a commit or starts with a dash', () => {
    const badIssue = run(['--role', 'reviewer', '--issue', '169; rm -rf x']);
    expect(badIssue.status).not.toBe(0);
    const badBase = spawnSync(process.execPath, [script, '--role', 'reviewer', '--issue', '169', '--repo', repo, '--base', 'no-such-ref', '--brief', briefFile], { encoding: 'utf8', timeout: 20_000 });
    expect(badBase.status).not.toBe(0);
    expect(badBase.stderr).toContain('base is not a commit');
    const dash = spawnSync(process.execPath, [script, '--role', 'reviewer', '--issue', '169', '--repo', repo, '--base=--output=x', '--brief', briefFile], { encoding: 'utf8', timeout: 20_000 });
    expect(dash.status).not.toBe(0);
  });

  it('refuses secret-looking paths and paths outside the repo', () => {
    writeFileSync(join(repo, '.env'), 'TOKEN=x\n');
    const env = run(['--role', 'reviewer', '--issue', '169', '--files', '.env']);
    expect(env.status).not.toBe(0);
    expect(env.stderr).toContain('path not allowed');
    expect(env.stdout).not.toContain('TOKEN=x');
    const outside = run(['--role', 'reviewer', '--issue', '169', '--files', '../x']);
    expect(outside.status).not.toBe(0);
  });

  it('says when the verdict must be changes', () => {
    const r = run(['--role', 'reviewer', '--issue', '169', '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('verdict is "changes" when at least one finding is critical or high');
  });

  it('leaves out only the full files that do not fit --max-kb and names them', () => {
    writeFileSync(join(repo, 'src', 'big.ts'), Array.from({ length: 400 }, (_, i) => `export const big${i} = ${i};`).join('\n') + '\n');
    writeFileSync(join(repo, 'src', 'small.ts'), 'export const s = 1;\n');
    const r = run(['--role', 'reviewer', '--issue', '169', '--max-kb', '4', '--files', 'src/big.ts,src/small.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('### src/small.ts');
    expect(r.stdout).toMatch(/\s1\texport const s = 1;/);
    expect(r.stdout).not.toContain('### src/big.ts');
    expect(r.stdout).toContain('Left out to fit --max-kb: src/big.ts\n');
    expect(r.stdout).not.toContain('[full files left out');
    expect(Buffer.byteLength(r.stdout, 'utf8')).toBeLessThanOrEqual(4 * 1024);
    expect(r.stderr).toContain('trimmed to fit');
  });

  it('keeps the whole diff when the head and diff fit --max-kb alone, and leaves the files out', () => {
    const alone = run(['--role', 'reviewer', '--issue', '169']);
    expect(alone.status).toBe(0);
    const smallestKb = Buffer.byteLength(alone.stdout, 'utf8') / 1024;
    const r = run(['--role', 'reviewer', '--issue', '169', '--max-kb', String(smallestKb), '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('+export const b = 3;');
    expect(r.stdout).not.toContain('[… cut');
    expect(r.stdout).not.toContain('### src/a.ts');
    expect(r.stdout).not.toContain('## Files');
    expect(Buffer.byteLength(r.stdout, 'utf8')).toBeLessThanOrEqual(smallestKb * 1024);
    expect(r.stderr).toContain('trimmed to fit');
  });

  it('packs a 300 KB changed file in full by default, with nothing left out', () => {
    const lines = Array.from({ length: 10000 }, (_, i) => `export const w${i} = ${i};`);
    writeFileSync(join(repo, 'src', 'a.ts'), lines.join('\n') + '\n');
    git(repo, 'commit', '-qam', 'large');
    const r = run(['--role', 'reviewer', '--issue', '169', '--files', 'src/a.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('### src/a.ts');
    expect(r.stdout).toMatch(/\s10000\texport const w9999 = 9999;/);
    expect(r.stdout).not.toContain('[… cut');
    expect(r.stdout).not.toContain('Left out to fit');
  });

  it('keeps a small named file in full for the lead judge when the diff is over --max-kb, and names a big one as left out', () => {
    const big = Array.from({ length: 3000 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
    writeFileSync(join(repo, 'src', 'a.ts'), big);
    git(repo, 'commit', '-qam', 'big');
    writeFileSync(join(repo, 'src', 'small.ts'), 'export const s = 1;\n');
    writeFileSync(join(repo, 'src', 'big.ts'), Array.from({ length: 400 }, (_, i) => `export const big${i} = ${i};`).join('\n') + '\n');
    const r = run(['--role', 'lead-judge', '--issue', '559', '--max-kb', '4', '--files', 'src/big.ts,src/small.ts']);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/\[… cut \d+ KB\]/);
    expect(r.stdout).toContain('### src/small.ts');
    expect(r.stdout).toMatch(/\s1\texport const s = 1;/);
    expect(r.stdout).not.toContain('### src/big.ts');
    expect(r.stdout).toContain('Left out to fit --max-kb: src/big.ts\n');
    expect(Buffer.byteLength(r.stdout, 'utf8')).toBeLessThanOrEqual(4 * 1024);
    expect(r.stderr).toContain('trimmed to fit');
  });
});
