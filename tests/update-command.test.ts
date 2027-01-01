import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packageUpdateCommand, updateCommand, updatePlan } from '../src/server/update';

describe('updateCommand', () => {
  it('prints a plain path unquoted', () => {
    expect(updateCommand('/a/b')).toBe('cd /a/b && git pull && npm install');
  });

  it('quotes a path with a space so it pastes as one word', () => {
    expect(updateCommand('/home/me/My Projects/ft')).toMatch(/^cd '\/home\/me\/My Projects\/ft' && /);
  });
});

describe('updatePlan', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-tower-plan-'));
  const folder = (...parts: string[]) => {
    const dir = join(base, ...parts);
    mkdirSync(dir, { recursive: true });
    return dir;
  };

  it('pulls a clone and never puts its path in the run command', () => {
    const clone = folder('my clone & co');
    mkdirSync(join(clone, '.git'));
    expect(updatePlan(clone)).toEqual({ shown: `cd '${clone}' && git pull && npm install`, run: 'git pull && npm install' });
  });

  it('reinstalls a global copy with no path in it', () => {
    const global = folder('lib', 'node_modules', 'flow-tower');
    expect(updatePlan(global)).toEqual({ shown: 'npm install -g flow-tower@latest', run: 'npm install -g flow-tower@latest' });
  });

  it('shows the project install for a copy inside a project, and has no run command', () => {
    const project = folder('my app & co');
    writeFileSync(join(project, 'package.json'), '{}');
    const copy = folder('my app & co', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ shown: `cd '${project}' && npm install flow-tower@latest` });
    expect(packageUpdateCommand(copy)).toBeUndefined();
  });

  it('shows npx for an npx copy, and has no run command', () => {
    const npx = folder('_npx', '789', 'node_modules', 'flow-tower');
    expect(updatePlan(npx)).toEqual({ shown: 'npx flow-tower@latest' });
  });

  it('gives the global command from packageUpdateCommand, and the clone command too', () => {
    const global = folder('lib2', 'node_modules', 'flow-tower');
    expect(packageUpdateCommand(global)).toBe('npm install -g flow-tower@latest');
    const clone = folder('plain clone');
    mkdirSync(join(clone, '.git'));
    expect(packageUpdateCommand(clone)).toBe(`cd '${clone}' && git pull && npm install`);
  });
});
