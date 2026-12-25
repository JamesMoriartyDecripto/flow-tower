import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { voiceStore } from '../src/server/voice-memory';

describe('voice journal: the decision model and the models that answered', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tower-home-'));
  const store = voiceStore(dir);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const decision = { model: 'small-1', action: 'open', target: 'triage', p: 0.91, ms: 120.4, cost: 0.0002, threshold: 0.8 };

  it('keeps a decision turn with its full decision', () => {
    store.append({ ts: Date.now() - 4000, heard: 'apri il triaggio', route: 'decision', did: 'Opened triage', outcome: 'done', decision });
    expect(store.read().at(-1)).toMatchObject({ route: 'decision', decision: { model: 'small-1', action: 'open', target: 'triage', p: 0.91, ms: 120, cost: 0.0002, threshold: 0.8 } });
  });

  it('keeps the chat model, the speech model and the decision of an agent turn', () => {
    store.append({ ts: Date.now() - 3000, heard: 'spiegami', route: 'agent', did: 'Ok.', outcome: 'done', model: 'chat-9', sttModel: 'stt-2', decision });
    expect(store.read().at(-1)).toMatchObject({ route: 'agent', model: 'chat-9', sttModel: 'stt-2', decision: { model: 'small-1', action: 'open' } });
  });

  it('leaves out a decision with p above 1, a string p, or no action, and still writes the entry', () => {
    const ts = Date.now() - 2000;
    store.append({ ts, heard: 'uno', route: 'decision', did: 'x', outcome: 'done', decision: { ...decision, p: 1.2 } });
    store.append({ ts: ts + 1, heard: 'due', route: 'decision', did: 'x', outcome: 'done', decision: { ...decision, p: 'x' } });
    store.append({ ts: ts + 2, heard: 'tre', route: 'decision', did: 'x', outcome: 'done', decision: { model: 'small-1', p: 0.5 } });
    const kept = store.read(ts - 1);
    expect(kept.map((e) => e.heard)).toEqual(['uno', 'due', 'tre']);
    expect(kept.map((e) => e.decision)).toEqual([undefined, undefined, undefined]);
  });

  it('reads an unknown route back as a parser turn', () => {
    const e = store.append({ ts: Date.now() - 1000, heard: 'altro', route: 'other', did: 'x', outcome: 'done' });
    expect(e?.route).toBe('parser');
  });

  it('counts the decision cost in the stats next to the agent and speech to text cost', () => {
    const fresh = voiceStore(mkdtempSync(join(tmpdir(), 'flow-tower-cost-')));
    fresh.append({ ts: Date.now() - 500, heard: 'spiegami', route: 'agent', did: 'Ok.', outcome: 'done', ms: 900, cost: 0.001, sttCost: 0.0001, decision });
    expect(fresh.stats().cost).toBeCloseTo(0.0013, 6);
    rmSync(fresh.dir, { recursive: true, force: true });
  });
});
