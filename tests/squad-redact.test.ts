import { describe, expect, it } from 'vitest';
// The runner's helper is plain .mjs with no types; the test imports it directly.
import { redact, redactAll } from '../tools/squad/redact.mjs';

const K = 'abcdefghijklmnopqrstuvwxyz0123';

describe('redact', () => {
  it.each([
    ['env assignment', `AWS_SECRET_ACCESS_KEY=${K}`],
    ['escaped JSON field', JSON.stringify({ content: JSON.stringify({ password: K, api_key: K }) })],
    ['bearer header', `Authorization: Bearer ${K}`],
    ['sk- key', `sk-${K}`],
    ['GitHub token', `ghp_${K}`],
    ['password in URL', `postgres://u:${K}@h/db`],
    ['PEM private key', `-----BEGIN RSA PRIVATE KEY-----\n${K}\n-----END RSA PRIVATE KEY-----`],
  ])('removes the key from %s', (_, text) => {
    expect(redact(text)).not.toContain(K);
  });

  it.each([
    'the token budget is large',
    'const token = readToken()',
    'https://github.com/a/b#12',
    'max_tokens: 4096',
  ])('keeps ordinary text unchanged: %s', (text) => {
    expect(redact(text)).toBe(text);
  });

  it('replaces the user home folder with ~', () => {
    expect(redact('/home/ada/x')).toBe('~/x');
  });

  it.each([
    ['HOME=/home/ann/x', 'HOME=~/x'],
    ['PATH=/usr/bin:/home/ann/bin', 'PATH=/usr/bin:~/bin'],
    ['host:/home/ann/x', 'host:~/x'],
    ['a,/home/ann/x', 'a,~/x'],
    ['>/home/ann/log', '>~/log'],
    [String.raw`first\n/home/ann/x`, String.raw`first\n~/x`],
    ['-I/home/ann/include', '-I~/include'],
    ['-L/home/ann/lib', '-L~/lib'],
  ])('replaces a home path that follows a separator: %s (#525)', (text, expected) => {
    expect(redact(text)).toBe(expected);
  });

  it.each(['src/pages/home/Banner.tsx', 'https://github.com/home/x', './home/x', '../Users/list.ts'])(
    'keeps a path that only has home or Users as a name: %s (#525)',
    (text) => {
      expect(redact(text)).toBe(text);
    },
  );

  it('returns a long text without spaces unchanged, in time', () => {
    const text = 'a'.repeat(300_000);
    expect(redact(text)).toBe(text);
  });

  it('keeps the file name of a folder called home (#525)', () => {
    expect(redact('src/pages/home/Banner.tsx')).toBe('src/pages/home/Banner.tsx');
    expect(redact('https://github.com/home/x')).toBe('https://github.com/home/x');
  });

  it.each([
    '/home/ann/x',
    'file:///home/ann/x',
    '"/Users/ann/x"',
    '/mnt/c/Users/ann/x',
    '/var/home/ann/x',
  ])('drops the user name from a home path: %s', (text) => {
    expect(redact(text)).not.toContain('ann');
  });

  it('returns 1 MB texts without spaces in under 1 s', () => {
    for (const text of ['token_key_'.repeat(100_000), '_key'.repeat(250_000), 'x_pass'.repeat(166_000)]) {
      const started = performance.now();
      expect(redact(text)).toBe(text);
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });

  it('hides the value of a long name ending in _key and keeps the name', () => {
    const name = 'a'.repeat(60);
    const value = 'b'.repeat(24);
    const out = redact(`${name}_key=${value}`);
    expect(out).toContain(`${name}_key=`);
    expect(out).not.toContain(value);
  });
});

describe('redact unquoted passwords (#525)', () => {
  it.each([
    ['colon form', 'password: hunter2hunter2', 'password: [redacted]'],
    ['_pass name', 'DB_PASS=hunter22x', 'DB_PASS=[redacted]'],
    ['equals form', 'password = hunter2hunter2', 'password = [redacted]'],
  ])('removes an unquoted value in the %s', (_, text, expected) => {
    expect(redact(text)).toBe(expected);
  });

  it.each([
    'password: string',
    'password: process.env.PASSWORD',
    'password field: required',
  ])('keeps a password line with no secret value: %s', (text) => {
    expect(redact(text)).toBe(text);
  });

  it('returns a long repeated password line in time', () => {
    const text = 'password: '.repeat(30_000);
    const started = performance.now();
    redact(text);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe('redactAll', () => {
  it('redacts strings inside arrays and plain objects and keeps other values', () => {
    expect(redactAll({ a: ['/home/ada/x', 3, null], b: { c: `ghp_${K}` } })).toEqual({
      a: ['~/x', 3, null],
      b: { c: '[redacted]' },
    });
  });
});
