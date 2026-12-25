import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { voiceHandler, type VoiceConfig } from '../src/server/voice';

const upstreamBodies: Record<string, unknown>[] = [];
const fakeFetch = (async (_url: string, init: RequestInit) => {
  upstreamBodies.push(JSON.parse(init.body as string));
  return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Ecco.' } }], usage: { cost: 0.001 } }));
}) as unknown as typeof fetch;

const servers: ReturnType<typeof createServer>[] = [];
async function start(extra: Partial<VoiceConfig> = {}) {
  const server = createServer(voiceHandler({ model: 'openai/whisper-large-v3-turbo', zdr: true, key: 'sk-or-test', fetch: fakeFetch, ...extra }));
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterAll(() => servers.forEach((s) => s.close()));

const chat = (base: string, extra: Record<string, unknown> = {}) => fetch(`${base}/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-flow-tower-voice': '1' },
  body: JSON.stringify({ messages: [{ role: 'user', content: 'riassumi' }], tools: [], ...extra }),
});

describe('/api/voice/chat reasoning effort (#518)', () => {
  it('runs the default model at minimal effort', async () => {
    const base = await start();
    expect((await chat(base)).status).toBe(200);
    expect(upstreamBodies.at(-1)).toMatchObject({ model: 'meta/muse-ember-1.1', reasoning: { effort: 'minimal' } });
  });

  it('sends no reasoning key for another model when no effort is configured', async () => {
    const base = await start({ chatModel: 'google/gemini-3.5-flash-lite' });
    expect((await chat(base)).status).toBe(200);
    expect(upstreamBodies.at(-1)).not.toHaveProperty('reasoning');
  });

  it('sends the configured effort for another model', async () => {
    const base = await start({ chatModel: 'google/gemini-3.5-flash-lite', chatEffort: 'low' });
    expect((await chat(base)).status).toBe(200);
    expect(upstreamBodies.at(-1)).toMatchObject({ reasoning: { effort: 'low' } });
  });

  it('ignores an effort the server does not know and sends no reasoning key', async () => {
    const base = await start({ chatModel: 'google/gemini-3.5-flash-lite', chatEffort: 'turbo' });
    expect((await chat(base)).status).toBe(200);
    expect(upstreamBodies.at(-1)).not.toHaveProperty('reasoning');
  });

  it('asks the other model for tool_choice none on the last step', async () => {
    const base = await start({ chatModel: 'google/gemini-3.5-flash-lite' });
    expect((await chat(base, { answer: true })).status).toBe(200);
    expect(upstreamBodies.at(-1)).toMatchObject({ tool_choice: 'none' });
  });

  it('asks the default meta/ model for tool_choice auto on the last step, since its endpoint refuses none', async () => {
    const base = await start();
    expect((await chat(base, { answer: true })).status).toBe(200);
    expect(upstreamBodies.at(-1)).toMatchObject({ tool_choice: 'auto' });
  });

  it('answers the configured effort on GET /', async () => {
    const base = await start();
    const info = await (await fetch(`${base}/`)).json() as { effort?: string };
    expect(info.effort).toBe('minimal');
  });
});
