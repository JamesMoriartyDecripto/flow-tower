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

  it('returns a long text without spaces unchanged, in time', () => {
    const text = 'a'.repeat(300_000);
    expect(redact(text)).toBe(text);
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
