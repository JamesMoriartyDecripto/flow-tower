import { beforeAll, describe, expect, it, afterEach, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { ResolvedTower } from '../src/core/types';

let narrate: typeof import('../src/app/voice/narrate');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  narrate = await import('../src/app/voice/narrate');
});
afterEach(() => vi.unstubAllGlobals());

const { workspace: ws } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
const squad = ws.towers['dev-squad/dev-squad.tower.yaml'];

describe('the tour keeps node names as written (#518)', () => {
  it('tells the narrator to copy each node label exactly and never translate it', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: {} }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await narrate.narrateLayer(squad as ResolvedTower, 0, { said: 'guided tour' });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as {
      messages: { role: string; content: string }[];
    };
    const system = body.messages.find((m) => m.role === 'system')!.content;
    expect(system).toContain('copied exactly as written in the brief and never translated');
  });

  it('asks for the sentence to contain the label never translated', () => {
    expect(JSON.stringify(narrate.NARRATE_TOOL)).toContain('It contains the node label exactly as given, never translated.');
  });
});
