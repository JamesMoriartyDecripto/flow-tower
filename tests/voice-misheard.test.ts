import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import { decisionQuestions, MISHEARD, targetsOf } from '../src/core/voice-intents';
import type { ResolvedTower } from '../src/core/types';

/** Words speech-to-text garbles for "nodo" are read as the node (#518): the prompts say so, and a node target carries its key. */
describe('misheard words (#518)', () => {
  let tower: ResolvedTower;
  let decide: typeof import('../src/app/voice/decide');
  let referents: typeof import('../src/app/voice/referents');
  let agent: typeof import('../src/app/voice/agent');
  let useStore: typeof import('../src/app/store').useStore;

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    decide = await import('../src/app/voice/decide');
    referents = await import('../src/app/voice/referents');
    agent = await import('../src/app/voice/agent');
    ({ useStore } = await import('../src/app/store'));
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    tower = workspace.towers[workspace.projects[0]];
    useStore.getState().setWorkspace(workspace);
    useStore.getState().openProject(workspace.projects[0]);
  });

  beforeEach(() => {
    useStore.getState().select(undefined);
    useStore.getState().focusLayer(undefined);
    useStore.setState({ library: false });
    useStore.getState().openProject(useStore.getState().workspace!.projects[0]);
  });

  it('is in the instructions of both decision questions', () => {
    const { questions } = decisionQuestions('Spiegami questo nuovo video.', targetsOf(tower));
    expect(questions.action.instructions).toContain(MISHEARD);
    expect(questions.target.instructions).toContain(MISHEARD);
  });

  it('is in the system message the agent sends each turn', async () => {
    let sent: { messages: { role: string; content: string }[] } | undefined;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.endsWith('/api/voice/chat')) sent ??= JSON.parse(init.body as string);
      return new Response('data: {"choices":[{"delta":{"content":"Ecco."}}]}\n\ndata: [DONE]\n\n');
    });
    await agent.converse('spiegami questo nuovo video');
    expect(sent?.messages[0].role).toBe('system');
    expect(sent?.messages[0].content).toContain(MISHEARD);
  });

  describe('open_node_file with a target', () => {
    const act = (target: string) => decide.toAction({ action: 'open_node_file', target, p: 1 }, '', tower);

    it('carries the key of the node the target names', () => {
      const key = tower.layers[0].nodes[0].key;
      expect(act(key)).toEqual({ kind: 'its-file', index: 0, node: key });
    });

    it('leaves the node out for "none" and for a layer', () => {
      expect(act('none')).not.toHaveProperty('node');
      expect(act('layer_2')).not.toHaveProperty('node');
    });
  });

  describe('runItsFile with a node', () => {
    it('selects the node, focuses its layer and opens its file, though nothing was selected', () => {
      const key = 'intake.triage';
      const layer = tower.layers.findIndex((l) => l.nodes.some((n) => n.key === key));
      useStore.getState().focusLayer(layer === 0 ? 1 : 0);
      expect(referents.runItsFile(0, key)).toBe('roles/triage.md');
      expect(useStore.getState().selected).toBe(key);
      expect(useStore.getState().focusedLayer).toBe(layer);
      expect(useStore.getState().file).toMatchObject({ index: 0 });
    });

    it('with no node given, still answers for the selection', () => {
      useStore.getState().select(undefined);
      expect(referents.runItsFile(0)).toBe('No node selected');
    });
  });
});
