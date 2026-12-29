import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { TS_COMMANDS } from '../bin/commands.js';
import { PLAIN_JS_COMMANDS } from '../bin/tower-resolver.js';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const OPTIONS_SOURCE = resolve('bin/options.js');
// Every command the CLI takes: the plain-JS ones, the TypeScript ones, and help itself.
const COMMAND_NAMES = [...PLAIN_JS_COMMANDS, ...TS_COMMANDS.map((c) => c.name), 'help'];
const root = mkdtempSync(join(tmpdir(), 'flow-tower-help-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Runs the CLI from a fresh folder with a fresh user folder, with no stdin to read. */
function flow(...args: string[]) {
  const home = join(root, `home-${args.join('_').replace(/\W/g, '')}`);
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: root, encoding: 'utf8', timeout: 20_000, input: '', env: cleanEnv({ FLOW_TOWER_HOME: home }),
  });
}

describe('cli help (#563): the overview', () => {
  it('prints the grouped overview to stdout and exits 0 for --help and -h', { timeout: 30_000 }, () => {
    for (const flag of ['--help', '-h']) {
      const r = flow(flag);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('Commands');
      expect(r.stdout).toContain('Further help');
    }
  });

  it('prints the overview to stdout, nothing to stderr, and exits 1 with no arguments', { timeout: 30_000 }, () => {
    const r = flow();
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('Commands');
    expect(r.stderr).toBe('');
  });

  it('keeps every line within 80 columns', { timeout: 30_000 }, () => {
    const lines = flow('--help').stdout.split('\n');
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(80);
  });

  it('lists every command the CLI takes, plain-JS and TypeScript alike', { timeout: 30_000 }, () => {
    const out = flow('--help').stdout;
    for (const name of COMMAND_NAMES) expect(out).toMatch(new RegExp(`^ {4}${name}\\b`, 'm'));
  });

  it('writes no escape sequences when stdout is a pipe', { timeout: 30_000 }, () => {
    expect(flow('--help').stdout).not.toContain('\x1b[');
  });
});

describe('cli help (#563): command pages', () => {
  it('prints each table command page for help <command> and <command> --help, exit 0', { timeout: 120_000 }, () => {
    for (const name of COMMAND_NAMES) {
      const viaHelp = flow('help', name);
      expect(viaHelp.status).toBe(0);
      expect(viaHelp.stdout).toContain(`flow-tower ${name}\n  `);
      expect(viaHelp.stderr).toBe('');

      if (name === 'help') continue;
      const viaFlag = flow(name, '--help');
      expect(viaFlag.status).toBe(0);
      expect(viaFlag.stdout).toBe(viaHelp.stdout);
    }
  });

  it('prints a web address for the docs page of each command, and that docs file exists', { timeout: 120_000 }, () => {
    for (const name of COMMAND_NAMES) {
      const url = flow('help', name).stdout.match(/^  Docs: (\S+)$/m)?.[1] ?? '';
      expect(url).toMatch(/^https:\/\//);
      expect(existsSync(resolve(url.split('/blob/main/')[1]))).toBe(true);
    }
  });

  it('answers -h after a command the same as --help', { timeout: 30_000 }, () => {
    expect(flow('serve', '-h').stdout).toBe(flow('help', 'serve').stdout);
  });

  it('prints the overview for help with no command name, exit 0', { timeout: 30_000 }, () => {
    const r = flow('help');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Commands');
  });

  it('gives help precedence over other arguments, with exit 0 and no stderr', { timeout: 30_000 }, () => {
    const r = flow('--help', 'not-a-tower.tower.yaml', '--bogus-option');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Commands');
    expect(r.stderr).toBe('');
  });

  it('answers help for a command before any stdin is read', { timeout: 30_000 }, () => {
    const r = spawnSync(process.execPath, [CLI, 'emit', '--help'], {
      cwd: root, encoding: 'utf8', timeout: 20_000, input: '', env: cleanEnv({ FLOW_TOWER_HOME: join(root, 'home-emit-help') }),
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('flow-tower emit');
  });
});

describe('cli help (#563): usage errors from the table', () => {
  it('prints the table usage to stderr and exits 2 for a token command with no subcommand', { timeout: 30_000 }, () => {
    const r = flow('token');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('usage: flow-tower token add <id> | list | revoke <id> | pause <id> | resume <id>\n');
    expect(r.stdout).toBe('');
  });

  it('prints the table usage to stderr and exits 2 for a copy with no example', { timeout: 30_000 }, () => {
    const r = flow('copy');
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('usage: flow-tower copy <example> [dest] | --list\n');
  });

  it('prints the table usage to stderr and exits 1 for a library remove with no path', { timeout: 30_000 }, () => {
    const r = flow('library', 'remove');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('usage: flow-tower library add <path>... | list | remove <path>\n');
  });

  it('prints the squad usage with the dynamic command name to stderr and exits 1', { timeout: 30_000 }, () => {
    const r = flow('squad', 'bogus');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^usage: .+ squad init <dir> \[--check "<command>"\] \[--force\] \| squad doctor <dir> \| squad key \[status\]\n$/);
  });
});

describe('cli help (#563): mistyped commands', () => {
  it('suggests the one close command for a typo, on stderr with exit 1', { timeout: 30_000 }, () => {
    const r = flow('serv');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('unknown command "serv". Did you mean: flow-tower serve?\n');
    expect(r.stdout).toBe('');
  });

  it('suggests a close command after help as well', { timeout: 30_000 }, () => {
    const r = flow('help', 'valdate');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('unknown command "valdate". Did you mean: flow-tower validate?\n');
  });

  it('suggests the close command for a typo followed by --help, not the overview', { timeout: 30_000 }, () => {
    const r = flow('validat', '--help');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('unknown command "validat". Did you mean: flow-tower validate?\n');
    expect(r.stdout).toBe('');
  });

  it('gives no suggestion for an unrelated name, which goes on to tower resolution', { timeout: 30_000 }, () => {
    const r = flow('zzqx');
    expect(r.status).toBe(1);
    expect(r.stderr).not.toContain('did you mean');
    expect(r.stderr).toMatch(/not found: .*zzqx\n/);
  });

  it('points an unknown option at the typed command help', { timeout: 30_000 }, () => {
    const r = flow('validate', '--bogus');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('(flow-tower validate --help lists the options)');
  });
});

describe('cli help (#563): the help names the options the parser takes', () => {
  const parsed = [...readFileSync(OPTIONS_SOURCE, 'utf8').matchAll(/^ {2}'?([a-z-]+)'?: \{ type:/gm)].map((m) => m[1]);
  const helpText = flow('help').stdout;

  it('finds the parser options (a guard on the source pattern itself)', () => {
    expect(parsed).toContain('allowed-host');
    expect(parsed.length).toBeGreaterThan(40);
  });

  it('names every parser option in the help', () => {
    const missing = parsed.filter((name) => !new RegExp(`--${name}\\b`).test(helpText));
    expect(missing).toEqual([]);
  });

  it('names no option in the table that the parser does not take', () => {
    const named = [...new Set([...helpText.matchAll(/--([a-z][a-z-]*)/g)].map((m) => m[1]))];
    expect(named.filter((name) => !parsed.includes(name))).toEqual([]);
  });
});

describe('cli help (#563): the table covers every command', () => {
  it('prints a page for every command', { timeout: 120_000 }, () => {
    for (const name of COMMAND_NAMES) {
      expect(flow(name, '--help').stdout).toMatch(new RegExp(`^flow-tower ${name}$`, 'm'));
    }
  });
});

describe('cli help (#563): an option before the command', () => {
  it('prints the command page when a value-taking option comes first', { timeout: 30_000 }, () => {
    expect(flow('--json', 'validate', '--help').stdout).toBe(flow('validate', '--help').stdout);
    expect(flow('--port', '5399', 'serve', '--help').stdout).toBe(flow('serve', '--help').stdout);
  });

  it('does not name a command that is only the value of an option in the unknown-option hint', { timeout: 30_000 }, () => {
    const r = flow('--port', 'serve', '--nope');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('(flow-tower --help lists the options)');
    expect(r.stderr).not.toContain('flow-tower serve --help');
  });
});
