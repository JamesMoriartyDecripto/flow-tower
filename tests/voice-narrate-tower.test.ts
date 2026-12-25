import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { ResolvedTower } from '../src/core/types';

let narrateTower: typeof import('../src/app/voice/narrate-tower').narrateTower;
let tower: ResolvedTower;
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  ({ narrateTower } = await import('../src/app/voice/narrate-tower'));
  const { workspace } = await loadLibrary(['examples/dev-squad']);
  tower = workspace.towers[workspace.projects[0]];
});

const toolReply = (args: unknown, cost: number) => new Response(JSON.stringify({
  message: { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'narrate_tower', arguments: JSON.stringify(args) } }] },
  ms: 1, cost,
}));
const textReply = (cost: number) => new Response(JSON.stringify({ message: { role: 'assistant', content: 'Reasoning only.' }, ms: 1, cost }));

const allLayers = (sentence: (n: number) => string) =>
  tower.layers.map((_, i) => ({ layer: i + 1, sentence: sentence(i + 1) }));

describe('narrateTower explains the whole tower in one request', () => {
  it('asks once with the narrate_tower tool, the Italian line, one brief entry per layer and 2400 tokens', async () => {
    const bodies: { tools: { function: { name: string } }[]; max_tokens: number; messages: { content: string }[] }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return toolReply({ intro: 'Ciao.', layers: allLayers((n) => `Livello ${n}.`) }, 0.001);
    });
    await narrateTower(tower, { said: 'spiega questo tower', language: 'it' });
    expect(bodies).toHaveLength(1);
    expect(bodies[0].tools.map((t) => t.function.name)).toEqual(['narrate_tower']);
    expect(bodies[0].max_tokens).toBe(2400);
    const user = bodies[0].messages[1].content;
    expect(user).toContain('Language: Italian');
    expect(user.match(/"layer":/g)).toHaveLength(tower.layers.length);
  });

  it('speaks the intro and the sentence of each layer from a good answer', async () => {
    vi.stubGlobal('fetch', async () => toolReply({ intro: '  Builds software.  ', layers: allLayers((n) => `Layer ${n} does its part.`) }, 0.002));
    const got = await narrateTower(tower, { said: 'explain' });
    expect(got.intro).toBe('Builds software.');
    expect(got.layers).toEqual(tower.layers.map((_, i) => `Layer ${i + 1} does its part.`));
    expect(got.fallback).toBe(false);
    expect(got.cost).toBe(0.002);
  });

  it('gives a layer its own text when the answer skips it, and ignores a layer number the tower does not have', async () => {
    const answered = allLayers((n) => `Layer ${n} does its part.`).filter((l) => l.layer !== 2);
    answered.push({ layer: 99, sentence: 'Not a layer.' });
    vi.stubGlobal('fetch', async () => toolReply({ intro: 'Builds software.', layers: answered }, 0));
    const got = await narrateTower(tower, { said: 'explain' });
    expect(got.fallback).toBe(false);
    expect(got.layers).toHaveLength(tower.layers.length);
    expect(got.layers[1]).toContain(tower.layers[1].title);
    expect(got.layers).not.toContain('Not a layer.');
    expect(got.layers[0]).toBe('Layer 1 does its part.');
  });

  it('speaks the tower own text after two failed asks, with one entry per layer', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', async () => { calls++; return textReply(0.001); });
    const got = await narrateTower(tower, { said: 'explain' });
    expect(calls).toBe(2);
    expect(got.fallback).toBe(true);
    expect(got.cost).toBeCloseTo(0.002);
    expect(got.intro.startsWith(tower.name)).toBe(true);
    expect(got.layers).toHaveLength(tower.layers.length);
    tower.layers.forEach((l, i) => expect(got.layers[i].startsWith(l.title)).toBe(true));
  });

  it('rethrows an abort raised mid-flight, without a fallback', async () => {
    const controller = new AbortController();
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls++;
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(narrateTower(tower, { said: 'explain' }, controller.signal)).rejects.toThrow();
    expect(calls).toBe(1);
  });
});
