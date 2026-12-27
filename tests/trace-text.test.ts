import { afterEach, describe, expect, it, vi } from 'vitest';
import { textOf, textsOf } from '../src/app/trace/texts';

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

  it('never has more than 6 requests open for 50 hashes', async () => {
    let open = 0;
    let most = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      open++;
      most = Math.max(most, open);
      await new Promise((done) => setTimeout(done, 1));
      open--;
      return reply(200, 'a body');
    }));
    const hashes = Array.from({ length: 50 }, (_, i) => hashOf(100 + i));
    const found = await textsOf(hashes);
    expect(Object.keys(found)).toHaveLength(50);
    expect(most).toBe(6);
  });

  it('leaves out the hashes the server no longer has', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith(hashOf(201)) ? reply(404) : reply(200, 'kept'))));
    const found = await textsOf([hashOf(200), hashOf(201), hashOf(202)]);
    expect(found).toEqual({ [hashOf(200)]: 'kept', [hashOf(202)]: 'kept' });
  });

  it('rejects when a request is refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(403)));
    await expect(textsOf([hashOf(300)])).rejects.toThrow('refused (403)');
  });
});
