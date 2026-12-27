import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadLibrary } from '../src/core/loader';
import { decisionQuestions, MAX_LAST, targetsOf } from '../src/core/voice-intents';
import { voiceHandler, type VoiceConfig } from '../src/server/voice';
import { parseCommand } from '../src/app/voice/commands';
import type { ResolvedTower, Workspace } from '../src/core/types';

describe('explain intents (#518)', () => {
  let workspace: Workspace;
  let tower: ResolvedTower;
  let decide: typeof import('../src/app/voice/decide');
  let calls: { url: string; body: Record<string, unknown> }[];

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    decide = await import('../src/app/voice/decide');
    ({ workspace } = await loadLibrary(['examples/dev-squad']));
    tower = workspace.towers[workspace.projects[0]];
  });

  beforeEach(() => {
    calls = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('decisionQuestions', () => {
    it('states only what was heard when there is no last answer', () => {
      expect(decisionQuestions('portami su', targetsOf(tower)).state).toBe('Heard: "portami su"');
    });

    it('states the last answer before what was heard, with its quotes made single and whitespace collapsed', () => {
      const { state } = decisionQuestions('ma io la vedo', targetsOf(tower), 'Ecco  "il\nfile"');
      expect(state).toBe(`The app just said: "Ecco 'il file'"\nHeard: "ma io la vedo"`);
    });
  });

  describe('/api/voice/decide with last', () => {
    const answered = () => new Response(JSON.stringify({
      answers: { action: { choice: 'ignore', probabilities: { ignore: 0.9 } }, target: { choice: 'none', probabilities: { none: 0.9 } } },
    }));
    const decideRoute = async (body: unknown) => {
      const fetchFake = (async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(init.body as string) as Record<string, unknown> });
        return answered();
      }) as unknown as typeof fetch;
      const config: VoiceConfig = { model: 'm', zdr: false, key: 'sk-or-test', fetch: fetchFake };
      const server = createServer(voiceHandler(config));
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      const { port } = server.address() as AddressInfo;
      try {
        return await fetch(`http://127.0.0.1:${port}/decide`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-flow-tower-voice': '1' },
          body: JSON.stringify(body),
        });
      } finally {
        server.close();
      }
    };
    const targets = { none: 'No layer or node is named or described' };

    it('refuses a last over MAX_LAST characters with 400 and no upstream call', async () => {
      const res = await decideRoute({ heard: 'x', targets, last: 'x'.repeat(MAX_LAST + 1) });
      expect(res.status).toBe(400);
      expect(calls).toHaveLength(0);
    });

    it('forwards a last of exactly MAX_LAST characters into the state', async () => {
      const res = await decideRoute({ heard: 'x', targets, last: 'y'.repeat(MAX_LAST) });
      expect(res.status).toBe(200);
      expect(calls[0].body.state).toBe(`The app just said: "${'y'.repeat(MAX_LAST)}"\nHeard: "x"`);
    });
  });

  describe('decide and the last answer', () => {
    const answer = (action: string, p: number) => () => Response.json({ action, target: 'none', p });
    let reply: () => Response;

    beforeEach(() => {
      reply = answer('ignore', 0.85);
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(init.body as string) as Record<string, unknown> });
        return reply();
      });
    });

    it('sends the agent answer as last after rememberReply, and drops it after two minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      decide.rememberReply('Ecco il file del nodo');
      await decide.decide('ma io la vedo', tower, 0.7);
      expect(calls[0].body.last).toBe('Ecco il file del nodo');
      vi.setSystemTime(new Date('2026-01-01T10:02:00.001Z'));
      await decide.decide('ma io la vedo', tower, 0.7);
      expect(calls[1].body.last).toBeUndefined();
    });

    it('cuts the last answer to MAX_LAST characters', async () => {
      decide.rememberReply('z'.repeat(MAX_LAST + 50));
      await decide.decide('ma io la vedo', tower, 0.7);
      expect(calls.at(-1)?.body.last).toBe('z'.repeat(MAX_LAST));
    });

    it('drops an ignore after the app spoke only at 0.97 or more', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      decide.rememberReply('Ecco il file');
      reply = answer('ignore', 0.83);
      expect((await decide.decide('ma io la vedo', tower, 0.7)).ignore).toBeUndefined();
      reply = answer('ignore', 0.9);
      expect((await decide.decide('ma io la vedo', tower, 0.7)).ignore).toBeUndefined();
      reply = answer('ignore', 0.98);
      expect((await decide.decide('ma io la vedo', tower, 0.7)).ignore).toBe(true);
    });

    it('drops an ignore without a recent answer from 0.9, not below', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T10:05:00Z'));
      reply = answer('ignore', 0.85);
      expect((await decide.decide('ma io la vedo', tower, 0.7)).ignore).toBeUndefined();
      reply = answer('ignore', 0.95);
      expect((await decide.decide('ma io la vedo', tower, 0.7)).ignore).toBe(true);
    });

    it('does not trust an ignore below the threshold, even with a last answer', async () => {
      decide.rememberReply('Ecco il file');
      expect((await decide.decide('ma io la vedo', tower, 0.9)).ignore).toBeUndefined();
    });
  });

  describe('toAction explain_layer', () => {
    const act = (target: string, text = 'spiegami un livello') =>
      decide.toAction({ action: 'explain_layer', target, p: 1 }, text, tower);

    it('starts the tour at the layer the target names', () => {
      expect(act('layer_3')).toEqual({ kind: 'tour', op: 'start', said: 'spiegami un livello', lang: 'it', layer: 2 });
    });

    it('stays here when the target names no layer', () => {
      expect(act('none')).toMatchObject({ kind: 'tour', layer: 'here' });
    });

    it('stays here when the layer named does not exist', () => {
      expect(act('layer_99')).toMatchObject({ kind: 'tour', layer: 'here' });
    });
  });

  describe('phrases of the Italian tour', () => {
    const parse = (text: string) => parseCommand(text, { ws: workspace, tower });

    it.each([
      'fammi una panoramica della torre',
      'fammi una panoramica di questa torre',
      'panoramica della torre',
      'panoramica della torre e dei livelli',
      'fammi una panoramica della torre e dei nodi',
      'panoramica di questa torre e dei livelli e dei nodi',
    ])('starts the tour for "%s"', (text) => {
      expect(parse(text)).toMatchObject({ kind: 'tour', op: 'start', lang: 'it' });
    });

    it.each(['panoramica', 'fammi una panoramica'])('keeps "%s" as the whole tower', (text) => {
      expect(parse(text)).toEqual({ kind: 'overview' });
    });
  });
});
