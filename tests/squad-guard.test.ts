import path from 'node:path';
import { expect, test } from 'vitest';
// @ts-expect-error plain .mjs without declarations
import { relPosix } from '../tools/squad/guard.mjs';

test('relPosix gives a / path for a Windows repo file', () => {
  expect(relPosix('C:\\repo', 'C:\\repo\\scripts\\x\\y.py', path.win32)).toBe('scripts/x/y.py');
});

test('relPosix starts with .. for a Windows path outside the repo', () => {
  expect(relPosix('C:\\repo', 'C:\\other\\a', path.win32).startsWith('..')).toBe(true);
});

test('relPosix gives a / path on posix', () => {
  expect(relPosix('/repo', '/repo/src/a.ts')).toBe('src/a.ts');
});
