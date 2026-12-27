import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { voiceHandler, type VoiceConfig } from '../src/server/voice';
import { targetsOf } from '../src/core/voice-intents';
import type { ResolvedTower } from '../src/core/types';

const servers: ReturnType<typeof createServer>[] = [];
afterAll(() => servers.forEach((s) => s.close()));

const goodAnswers = { action: { choice: 'go_to_node', probabilities: { go_to_node: 0.9 } }, target: { choice: 'a.b', probabilities: { 'a.b': 0.8 } } };

function harness(answer: Response | ((url: string, body: Record<string, unknown>) => Response), extra: Partial<VoiceConfig> = {}) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFake = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    calls.push({ url, body });
    return typeof answer === 'function' ? answer(url, body) : answer.clone();
  }) as unknown as typeof fetch;
  const config: VoiceConfig = { model: 'openai/whisper-large-v3-turbo', zdr: true, key: 'sk-or-test', fetch: fetchFake, ...extra };
  return { calls, config };
}

async function start(config: VoiceConfig) {
  const server = createServer(voiceHandler(config));
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const answered = (answers: unknown, cost?: number) => new Response(JSON.stringify({ answers, usage: { cost } }));

const decide = (base: string, body: unknown, headers: Record<string, string> = { 'x-flow-tower-voice': '1' }) => fetch(`${base}/decide`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

const heard = 'vai al nodo di login';
const targets = { 'a.b': 'Node "login" (agent) in layer 1.', none: 'No layer or node is named or described' };

describe('/api/voice/decide', () => {
  it('returns the action, the target, the lower probability and the cost, and asks the model with ZDR', async () => {
    const { calls, config } = harness(answered(goodAnswers, 0.0002));
    const res = await decide(await start(config), { heard, targets });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ action: 'go_to_node', target: 'a.b', p: 0.8, cost: 0.0002, model: 'google/gemini-decision-2' });
    expect(calls[0].url).toMatch(/\/decisions$/);
    expect(calls[0].body).toMatchObject({ provider: { zdr: true }, state: `Heard: "${heard}"` });
    expect(Object.keys((calls[0].body.questions as Record<string, unknown>)).sort()).toEqual(['action', 'target']);
  });

  it('takes a non-navigation action at its own probability', async () => {
    const { config } = harness(answered({
      action: { choice: 'back', probabilities: { back: 0.95 } },
      target: { choice: 'none', probabilities: { none: 0.4 } },
    }));
    const res = await decide(await start(config), { heard, targets });
    expect(await res.json()).toMatchObject({ action: 'back', target: 'none', p: 0.95 });
  });

  it('answers 502 when the model picks an action that is not an intent', async () => {
    const { config } = harness(answered({ ...goodAnswers, action: { choice: 'fly', probabilities: { fly: 0.9 } } }));
    expect((await decide(await start(config), { heard, targets })).status).toBe(502);
  });

  it('answers 502 when the upstream call fails', async () => {
    const { config } = harness(new Response(JSON.stringify({ error: { message: 'boom' } }), { status: 500 }));
    expect((await decide(await start(config), { heard, targets })).status).toBe(502);
  });

  it('refuses a bad heard or bad targets with 400 and no upstream call', async () => {
    const { calls, config } = harness(answered(goodAnswers));
    const base = await start(config);
    const bad: unknown[] = [
      { targets },
      { heard: 'x'.repeat(501), targets },
      { heard, targets: {} },
      { heard, targets: Object.fromEntries(Array.from({ length: 401 }, (_, i) => [`k${i}`, 'x'])) },
      { heard, targets: { 'a.b': 7 } },
    ];
    for (const body of bad) expect((await decide(base, body)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('refuses a space that is neither tower nor trace with 400, and asks the trace questions for trace', async () => {
    const { calls, config } = harness(answered({ action: { choice: 'go_to_phase', probabilities: { go_to_phase: 0.9 } }, target: { choice: 'a.b', probabilities: { 'a.b': 0.8 } } }));
    const base = await start(config);
    expect((await decide(base, { heard, targets, space: 'library' })).status).toBe(400);
    expect(calls).toHaveLength(0);
    const traced = await decide(base, { heard, targets, space: 'trace' });
    expect(await traced.json()).toMatchObject({ action: 'go_to_phase', target: 'a.b', p: 0.8 });
    expect(calls[0].body).toMatchObject({ state: `Heard: "${heard}"` });
    expect(JSON.stringify(calls[0].body)).toContain('phases, runs and roles');
    expect(calls[0].body).toMatchObject({ questions: { action: { criteria: { go_to_phase: expect.any(String), ignore: expect.any(String) } } } });
  });

  it('accepts heard of exactly 500 characters', async () => {
    const { calls, config } = harness(answered(goodAnswers));
    const res = await decide(await start(config), { heard: 'x'.repeat(500), targets });
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it('answers 503 when the decision model is off, and GET / has no decision', async () => {
    const { calls, config } = harness(answered(goodAnswers), { decisionModel: 'off' });
    const base = await start(config);
    expect((await decide(base, { heard, targets })).status).toBe(503);
    expect(calls).toHaveLength(0);
    const info = await (await fetch(base, { headers: {} })).json() as Record<string, unknown>;
    expect(info).not.toHaveProperty('decision');
  });

  it('GET / names the default decision model and threshold', async () => {
    const base = await start(harness(answered(goodAnswers)).config);
    expect(await (await fetch(base)).json()).toMatchObject({ decision: 'google/gemini-decision-2', threshold: 0.7 });
  });

  it('falls back to the default threshold when decisionThreshold is out of range', async () => {
    const base = await start(harness(answered(goodAnswers), { decisionThreshold: 5 }).config);
    expect(await (await fetch(base)).json()).toMatchObject({ threshold: 0.7 });
  });

  it('answers 503 without an API key, and 403 without the page header', async () => {
    const { config } = harness(answered(goodAnswers), { key: undefined });
    expect((await decide(await start(config), { heard, targets })).status).toBe(503);
    const keyed = await start(harness(answered(goodAnswers)).config);
    expect((await decide(keyed, { heard, targets }, {})).status).toBe(403);
  });
});

describe('targetsOf', () => {
  it('lists none first, then each layer as layer_<n>, then each node by its key', () => {
    const node = { id: 'n1', key: 'alpha.login', layer: 'alpha', type: 'agent', label: 'login', description: 'Checks the password', tools: [], files: [], optionalFiles: [], missingOptional: [], status: 'idle', resources: [], ops: {}, meta: {} };
    const tower = { id: 't', name: 'T', tags: [], runtimes: {}, links: [], issues: [], layers: [{ id: 'alpha', index: 0, title: 'Alpha', nodes: [node], edges: [] }] } as unknown as ResolvedTower;
    const keys = Object.keys(targetsOf(tower));
    expect(keys).toEqual(['none', 'layer_1', 'alpha.login']);
    expect(targetsOf(tower)['layer_1']).toBe('Layer 1: Alpha');
  });
});
