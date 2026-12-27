import { describe, expect, it } from 'vitest';
import { redact } from '../src/core/redact';
// The squad runner's helper is plain .mjs with no types; the test runs it on the same samples.
import { redact as redactRunner } from '../tools/squad/redact.mjs';

const K = 'abcdefghijklmnopqrstuvwxyz0123';

const samples = [
  `AWS_SECRET_ACCESS_KEY=${K}`,
  JSON.stringify({ content: JSON.stringify({ password: K, api_key: K }) }),
  `Authorization: Bearer ${K}`,
  `sk-${K}`,
  `ghp_${K}`,
  `postgres://u:${K}@h/db`,
  `-----BEGIN RSA PRIVATE KEY-----\n${K}\n-----END RSA PRIVATE KEY-----`,
  'password: hunter2hunter2',
  'password = hunter2hunter2',
  '/home/ada/x',
  '/Users/ada/notes.md',
  'C:\\Users\\ada\\notes.txt',
  '-home-ada-project-src',
  'the token budget is large',
  'const token = readToken()',
  'https://github.com/a/b#12',
  'max_tokens: 4096',
  'password: string',
];

describe('redact', () => {
  it.each([
    ['env assignment', `AWS_SECRET_ACCESS_KEY=${K}`],
    ['escaped JSON field', samples[1]],
    ['bearer header', `Authorization: Bearer ${K}`],
    ['sk- key', `sk-${K}`],
    ['GitHub token', `ghp_${K}`],
    ['password in URL', `postgres://u:${K}@h/db`],
    ['PEM private key', samples[6]],
  ])('removes the secret from %s', (_, text) => {
    expect(redact(text)).not.toContain(K);
  });

  it('replaces the user home folder with ~', () => {
    expect(redact('/home/ada/x')).toBe('~/x');
    expect(redact('/Users/ada/notes.md')).toBe('~/notes.md');
    expect(redact('C:\\Users\\ada\\notes.txt')).toBe('~\\notes.txt');
    expect(redact('-home-ada-project-src')).toBe('-~-project-src');
  });

  it.each([
    'the token budget is large',
    'const token = readToken()',
    'https://github.com/a/b#12',
    'max_tokens: 4096',
    'password: string',
  ])('keeps ordinary text unchanged: %s', (text) => {
    expect(redact(text)).toBe(text);
  });

  it('writes the unquoted password as [redacted]', () => {
    expect(redact('password: hunter2hunter2')).toBe('password: [redacted]');
    expect(redact('password = hunter2hunter2')).toBe('password = [redacted]');
  });

  it('gives the same result as the squad runner on every sample', () => {
    for (const text of samples) {
      expect(redact(text)).toBe(redactRunner(text));
    }
  });
});
