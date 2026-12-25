import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { voiceHandler, type VoiceConfig } from '../src/server/voice';

const upstreamBodies: Record<string, unknown>[] = [];
const fakeFetch = (async (_url: string, init: RequestInit) => {
  upstreamBodies.push(JSON.parse(init.body as string));
  return new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), { headers: { 'Content-Type': 'application/octet-stream' } });
}) as unknown as typeof fetch;

const servers: ReturnType<typeof createServer>[] = [];
async function start(cfg: Partial<VoiceConfig>) {
  const server = createServer(voiceHandler({ model: 'openai/whisper-large-v3-turbo', zdr: true, key: 'sk-or-test', fetch: fakeFetch, ...cfg }));
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/speak`;
}
afterAll(() => servers.forEach((s) => s.close()));

const speak = (url: string) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-flow-tower-voice': '1' },
  body: JSON.stringify({ text: 'Ciao.' }),
});

describe('/api/voice/speak format (#518)', () => {
  it('speaks the default Google voice as calm wav with delivery instructions', async () => {
    const r = await speak(await start({}));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/wav');
    const sent = upstreamBodies.at(-1)!;
    expect(sent).toMatchObject({
      model: 'google/gemini-3.8-flash-lite-tts', voice: 'Algieba', response_format: 'wav', provider: { zdr: true },
    });
    expect(typeof sent.instructions).toBe('string');
    expect((sent.instructions as string).length).toBeGreaterThan(0);
  });

  it('gives an ElevenLabs model its own voice, mp3 and no instructions', async () => {
    const r = await speak(await start({ ttsModel: 'elevenlabs/eleven-flash-v2.5' }));
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    const sent = upstreamBodies.at(-1)!;
    expect(sent).toMatchObject({ model: 'elevenlabs/eleven-flash-v2.5', voice: 'alice', response_format: 'mp3' });
    expect(sent).not.toHaveProperty('instructions');
  });

  it('keeps a configured voice on an ElevenLabs model', async () => {
    await speak(await start({ ttsModel: 'elevenlabs/eleven-flash-v2.5', voice: 'george' }));
    expect(upstreamBodies.at(-1)).toMatchObject({ voice: 'george', response_format: 'mp3' });
  });
});
