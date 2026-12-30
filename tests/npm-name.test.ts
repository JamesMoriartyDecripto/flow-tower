import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const scope = [
  'skills',
  'docs',
  'integrations',
  'src',
  'bin',
  'tools/squad',
  ':!tools/squad/tasks',
  'examples',
  ':!examples/release-auditor/reports',
  'README.md',
];
// The package name an npx run or an npm install/exec names: the token after the command and its flags.
const installedName = /\b(?:npx|npm\s+(?:i|install|exec))(?:\s+-\S+)*\s+([^\s`'"|;&)]+)/g;
const exactName = /^flow-tower(@[^\s@]+)?$/;

function lookalikesIn(name: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) => {
    const names = [...line.matchAll(installedName)].map((m) => m[1]);
    const bad = names.some((n) => /flow/i.test(n) && /tower/i.test(n) && !exactName.test(n));
    return bad ? [`${name}:${i + 1}`] : [];
  });
}

describe('an npm install or npx run names the package flow-tower (#525)', () => {
  it('no tracked doc, script or config names a look-alike package', () => {
    const listed = execFileSync('git', ['ls-files', '--', ...scope], { cwd: root, encoding: 'utf8' });
    const files = listed
      .split('\n')
      .filter((f) => f && !/\.(png|jpe?g|gif|webp|woff2?|mp4|pdf)$/.test(f))
      .filter((f) => existsSync(join(root, f)));
    const hits = files.flatMap((f) => lookalikesIn(f, readFileSync(join(root, f), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('flags a look-alike name and passes the exact name with a flag or a version', () => {
    const flagged = ['npx flow_tower emit', 'npm i -g flowtower', 'npm install flow-tower-cli', 'npm exec flow-tower-kit'];
    const passed = ['npx flow-tower emit', 'npx -y flow-tower@latest', 'npm install -g flow-tower@latest', 'npm link', 'npm install in your flow-tower folder'];
    expect(lookalikesIn('sample.md', flagged.join('\n'))).toEqual(flagged.map((_, i) => `sample.md:${i + 1}`));
    expect(lookalikesIn('sample.md', passed.join('\n'))).toEqual([]);
  });
});
