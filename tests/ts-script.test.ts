import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isInstalled, tsScript } from '../bin/ts-script.js';

/** Folders that Node loads from lib/ in an installed package: their value imports need an explicit extension. */
const COMPILED_FOLDERS = ['cli', 'server', 'core', 'report'];
const VALUE_IMPORT = /^(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s+'(\.{1,2}\/[^']+)'/gm;

describe('tsScript (#11)', () => {
  it('runs the TypeScript source with type stripping in a checkout', () => {
    const args = tsScript('/work/flow-tower', 'config');
    expect(args.slice(0, 2)).toEqual(['--experimental-strip-types', '--no-warnings']);
    expect(args[2]).toMatch(/src[\\/]cli[\\/]config\.ts$/);
  });

  it('runs the compiled file from lib/ in an installed copy', () => {
    const args = tsScript('/opt/app/node_modules/flow-tower', 'token');
    expect(args).toHaveLength(1);
    expect(args[0]).toMatch(/lib[\\/]cli[\\/]token\.js$/);
  });

  it('recognises an installed copy with Windows separators', () => {
    expect(isInstalled('C:\\apps\\node_modules\\flow-tower')).toBe(true);
    expect(tsScript('C:\\apps\\node_modules\\flow-tower', 'token')[0]).toMatch(/lib[\\/]cli[\\/]token\.js$/);
  });

  it('treats a folder whose name only contains node_modules as a checkout', () => {
    expect(isInstalled('/work/my_node_modules/flow-tower')).toBe(false);
    expect(tsScript('/work/my_node_modules/flow-tower', 'token')[0]).toBe('--experimental-strip-types');
  });
});

describe('compiled sources (#11)', () => {
  it('gives every value import in the compiled folders an explicit extension', () => {
    const violations: string[] = [];
    for (const folder of COMPILED_FOLDERS) {
      const dir = resolve('src', folder);
      for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))) {
        const source = readFileSync(resolve(dir, file), 'utf8');
        for (const [, spec] of source.matchAll(VALUE_IMPORT)) {
          if (!/\.\w+$/.test(spec)) violations.push(`src/${folder}/${file} imports '${spec}'`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
