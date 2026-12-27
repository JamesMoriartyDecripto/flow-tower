import { afterEach, describe, expect, it, vi } from 'vitest';
import { setTexts, textOf } from '../src/app/trace/texts';

const hashOf = (n: number) => n.toString(16).padStart(64, '0');

function reply(status: number, body = '') {
  return { ok: status >= 200 && status < 300, status, text: async () => body };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('trace texts', () => {
  it('asks the server once per hash and gives every caller the same body', async () => {
    const fetch = vi.fn(async () => reply(200, 'the prompt'));
    vi.stubGlobal('fetch', fetch);
    const hash = hashOf(1);
    const [a, b] = await Promise.all([textOf(hash), textOf(hash)]);
    expect(a).toBe('the prompt');
    expect(b).toBe('the prompt');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(`/api/traces/text?hash=${hash}`);
  });

  it('resolves undefined when the body is gone (404)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(404)));
    await expect(textOf(hashOf(2))).resolves.toBeUndefined();
  });

  it('does not remember a refused request, so the next caller asks again', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply(403))
      .mockResolvedValueOnce(reply(200, 'the result'));
    vi.stubGlobal('fetch', fetch);
    const hash = hashOf(3);
    await expect(textOf(hash)).rejects.toThrow('refused (403)');
    await expect(textOf(hash)).resolves.toBe('the result');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('answers from the bodies a job carries before it asks the server', async () => {
    const fetch = vi.fn(async () => reply(200, 'from the server'));
    vi.stubGlobal('fetch', fetch);
    const hash = hashOf(4);
    setTexts({ [hash]: 'from the file' });
    await expect(textOf(hash)).resolves.toBe('from the file');
    expect(fetch).not.toHaveBeenCalled();
  });
});
