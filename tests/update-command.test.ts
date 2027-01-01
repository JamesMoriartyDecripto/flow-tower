import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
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

  const projectWith = (name: string, ...locks: string[]) => {
    const project = folder(name);
    writeFileSync(join(project, 'package.json'), '{}');
    for (const lock of locks) writeFileSync(join(project, lock), '');
    return project;
  };
  const npmPrefix = (name: string) => {
    const copy = folder(name, 'lib', 'node_modules', 'flow-tower', 'bin');
    writeFileSync(join(copy, 'flow-tower.js'), '');
    folder(name, 'bin');
    symlinkSync(join(copy, 'flow-tower.js'), join(base, name, 'bin', 'flow-tower'));
    return join(copy, '..');
  };

  it('pulls a clone and never puts its path in the run command', () => {
    const clone = folder('my clone & co');
    mkdirSync(join(clone, '.git'));
    expect(updatePlan(clone)).toEqual({ kind: 'clone', shown: `cd '${clone}' && git pull && npm install`, run: 'git pull && npm install' });
  });

  it('reinstalls a global copy that npm put in its prefix, with no path in it', () => {
    const global = npmPrefix('prefix1');
    expect(updatePlan(global)).toEqual({ kind: 'global', shown: 'npm install -g flow-tower@latest', run: 'npm install -g flow-tower@latest' });
  });

  it('reinstalls a Windows global copy with flow-tower.cmd beside node_modules', () => {
    const prefix = folder('win-prefix');
    writeFileSync(join(prefix, 'flow-tower.cmd'), '"%~dp0\\node_modules\\flow-tower\\bin\\flow-tower.js" %*\r\n');
    const global = folder('win-prefix', 'node_modules', 'flow-tower');
    expect(updatePlan(global)).toEqual({ kind: 'global', shown: 'npm install -g flow-tower@latest', run: 'npm install -g flow-tower@latest' });
  });

  it('is unknown for a flow-tower.cmd beside node_modules whose text does not name this CLI', () => {
    const prefix = folder('other-cmd-prefix');
    writeFileSync(join(prefix, 'flow-tower.cmd'), '@echo off\r\necho hello\r\n');
    const copy = folder('other-cmd-prefix', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'unknown' });
  });

  it('shows the project install for a copy inside a project, and has no run command', () => {
    const project = folder('my app & co');
    writeFileSync(join(project, 'package.json'), '{}');
    const copy = folder('my app & co', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'project', shown: `cd '${project}' && npm install flow-tower@latest` });
    expect(packageUpdateCommand(copy)).toBeUndefined();
  });

  it('shows the pnpm add for a pnpm project, whose copy sits under .pnpm', () => {
    const project = projectWith('pnpm-app', 'pnpm-lock.yaml');
    const copy = folder('pnpm-app', 'node_modules', '.pnpm', 'flow-tower@0.24.0', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'project', shown: `cd ${project} && pnpm add flow-tower@latest` });
  });

  it('shows the project install for a nested dependency, found from its first node_modules', () => {
    const project = folder('nested-app');
    writeFileSync(join(project, 'package.json'), '{}');
    const copy = folder('nested-app', 'node_modules', 'other', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'project', shown: `cd ${project} && npm install flow-tower@latest` });
  });

  it('shows yarn add for a project with yarn.lock', () => {
    const project = projectWith('yarn-app', 'yarn.lock');
    const copy = folder('yarn-app', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'project', shown: `cd ${project} && yarn add flow-tower@latest` });
  });

  it('shows bun add for a project with bun.lock, and for one with bun.lockb', () => {
    const lock = projectWith('bun-app', 'bun.lock');
    expect(updatePlan(folder('bun-app', 'node_modules', 'flow-tower'))).toEqual({ kind: 'project', shown: `cd ${lock} && bun add flow-tower@latest` });
    const oldLock = projectWith('bun-old-app', 'bun.lockb');
    expect(updatePlan(folder('bun-old-app', 'node_modules', 'flow-tower'))).toEqual({ kind: 'project', shown: `cd ${oldLock} && bun add flow-tower@latest` });
  });

  it('is unknown for a pnpm store copy, which is neither a project nor a global install', () => {
    const store = folder('store', 'v11', 'links', '@', 'flow-tower', '0.24.0', 'hash1', 'node_modules', 'flow-tower');
    expect(updatePlan(store)).toEqual({ kind: 'unknown' });
  });

  it('is unknown for a lib/node_modules copy without npm\'s flow-tower command beside it', () => {
    const lib = folder('lib3', 'node_modules', 'flow-tower');
    expect(updatePlan(lib)).toEqual({ kind: 'unknown' });
  });

  it('is unknown for a user script called bin/flow-tower beside node_modules, which is not npm\'s command', () => {
    const user = folder('user-script');
    folder('user-script', 'bin');
    writeFileSync(join(user, 'bin', 'flow-tower'), '#!/bin/sh\n');
    const copy = folder('user-script', 'lib', 'node_modules', 'flow-tower');
    expect(updatePlan(copy)).toEqual({ kind: 'unknown' });
  });

  it('shows npx for an npx copy, and has no run command', () => {
    const npx = folder('_npx', '789', 'node_modules', 'flow-tower');
    expect(updatePlan(npx)).toEqual({ kind: 'npx', shown: 'npx flow-tower@latest' });
  });

  it('gives the global command from packageUpdateCommand, and the clone command too', () => {
    const global = npmPrefix('prefix2');
    expect(packageUpdateCommand(global)).toBe('npm install -g flow-tower@latest');
    const clone = folder('plain clone');
    mkdirSync(join(clone, '.git'));
    expect(packageUpdateCommand(clone)).toBe(`cd '${clone}' && git pull && npm install`);
  });
});
