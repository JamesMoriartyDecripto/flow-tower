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
const registryCommand = /\b(npx\s+(-y\s+)?flow-tower\b|npm\s+(i|install|exec)(\s+-\S+)*\s+(-g\s+)?flow-tower\b)/;
const warning = /never|not on npm/;

function registryCommandsIn(name: string, text: string): string[] {
  return text.split('\n').flatMap((line, i) =>
    registryCommand.test(line) && !warning.test(line) ? [`${name}:${i + 1}`] : [],
  );
}

describe('the package name is not installed from the npm registry (#525)', () => {
  it('no tracked doc, script or config tells the reader to run flow-tower from npm', () => {
    const listed = execFileSync('git', ['ls-files', '--', ...scope], { cwd: root, encoding: 'utf8' });
    const files = listed
      .split('\n')
      .filter((f) => f && !/\.(png|jpe?g|gif|webp|woff2?|mp4|pdf)$/.test(f))
      .filter((f) => existsSync(join(root, f)));
    const hits = files.flatMap((f) => registryCommandsIn(f, readFileSync(join(root, f), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('flags a registry install or npx run and passes a link, a warning or a local install', () => {
    const flagged = ['npx flow-tower emit', 'npx -y flow-tower', 'npm i -g flow-tower', 'npm install flow-tower', 'npm exec flow-tower'];
    const passed = ['npm link', 'never npx flow-tower', 'npm install in your flow-tower folder', 'git pull && npm install'];
    expect(registryCommandsIn('sample.md', flagged.join('\n'))).toEqual(
      flagged.map((_, i) => `sample.md:${i + 1}`),
    );
    expect(registryCommandsIn('sample.md', passed.join('\n'))).toEqual([]);
  });
});
