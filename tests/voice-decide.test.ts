import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { ResolvedTower } from '../src/core/types';

/** The decision model's pick (#518): what the page does with a sure answer, and what it leaves to the agent. */
describe('decision model (#518)', () => {
  let tower: ResolvedTower;
  let decide: typeof import('../src/app/voice/decide');
  let useStore: typeof import('../src/app/store').useStore;
  let useVoice: typeof import('../src/app/voice/voice').useVoice;
  let key: string;
  let calls: string[];
  let answer: (url: string) => Response | Promise<Response>;

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    decide = await import('../src/app/voice/decide');
    ({ useStore } = await import('../src/app/store'));
    ({ useVoice } = await import('../src/app/voice/voice'));
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    tower = workspace.towers[workspace.projects[0]];
    useStore.getState().setWorkspace(workspace);
    useStore.getState().openProject(workspace.projects[0]);
    key = tower.layers[0].nodes[0].key;
  });

  beforeEach(() => {
    calls = [];
    answer = () => Response.json({});
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      return answer(url);
    });
    useStore.getState().select(undefined);
    useStore.setState({ library: false });
    useStore.getState().openProject(useStore.getState().workspace!.projects[0]);
    useVoice.setState({ agent: true, decideAt: undefined, options: undefined, did: undefined });
  });

  const decision = (body: Record<string, unknown>) => {
    answer = () => Response.json(body);
  };

  describe('toAction', () => {
    const act = (d: { action: string; target: string; p: number }, text = '') =>
      decide.toAction(d as Parameters<typeof decide.toAction>[0], text, tower);

    it('goes to the layer the target names, and to nothing when the layer does not exist', () => {
      expect(act({ action: 'go_to_layer', target: 'layer_2', p: 1 })).toEqual({ kind: 'layer', index: 1 });
      expect(act({ action: 'go_to_layer', target: 'layer_99', p: 1 })).toBeUndefined();
    });

    it('goes to the node the target names, follows the target not the action, and to nothing for "none"', () => {
      expect(act({ action: 'go_to_node', target: key, p: 1 })).toEqual({ kind: 'node', tower: tower.id, key });
      expect(act({ action: 'go_to_node', target: 'layer_2', p: 1 })).toEqual({ kind: 'layer', index: 1 });
      expect(act({ action: 'go_to_node', target: 'none', p: 1 })).toBeUndefined();
    });

    it('enters the sub-tower of the node the target names, the selected one for "none", and nothing for a layer', () => {
      expect(act({ action: 'enter_sub_tower', target: key, p: 1 })).toEqual({ kind: 'enter', node: key });
      expect(act({ action: 'enter_sub_tower', target: 'none', p: 1 })).toEqual({ kind: 'enter' });
      expect(act({ action: 'enter_sub_tower', target: 'layer_2', p: 1 })).toBeUndefined();
    });

    it('maps the view, library, file, step, scroll, mic and tour actions to their commands', () => {
      expect(act({ action: 'overview', target: 'none', p: 1 })).toEqual({ kind: 'overview' });
      expect(act({ action: 'back', target: 'none', p: 1 })).toEqual({ kind: 'back' });
      expect(act({ action: 'library', target: 'none', p: 1 })).toEqual({ kind: 'library' });
      expect(act({ action: 'map_view', target: 'none', p: 1 })).toEqual({ kind: 'view', view: 'map' });
      expect(act({ action: 'tower_view', target: 'none', p: 1 })).toEqual({ kind: 'view', view: 'tower' });
      expect(act({ action: 'open_node_file', target: 'none', p: 1 })).toEqual({ kind: 'its-file', index: 0 });
      expect(act({ action: 'close_file', target: 'none', p: 1 })).toEqual({ kind: 'close-file' });
      expect(act({ action: 'next', target: 'none', p: 1 })).toEqual({ kind: 'step', dir: 1, what: 'auto' });
      expect(act({ action: 'previous', target: 'none', p: 1 })).toEqual({ kind: 'step', dir: -1, what: 'auto' });
      expect(act({ action: 'scroll_down', target: 'none', p: 1 })).toEqual({ kind: 'scroll', to: 'down' });
      expect(act({ action: 'scroll_up', target: 'none', p: 1 })).toEqual({ kind: 'scroll', to: 'up' });
      expect(act({ action: 'show_all_types', target: 'none', p: 1 })).toEqual({ kind: 'types' });
      expect(act({ action: 'mic_off', target: 'none', p: 1 })).toEqual({ kind: 'mic-off' });
      expect(act({ action: 'guided_tour', target: 'none', p: 1 }, 'fammi un giro')).toEqual({ kind: 'tour', op: 'start', said: 'fammi un giro', lang: 'it', overview: true });
    });

    it('filters to the types named in the words, and to nothing when none is named', () => {
      expect(act({ action: 'filter_types', target: 'none', p: 1 }, 'voglio vedere solo gli strumenti')).toEqual({ kind: 'types', only: ['tool'] });
      expect(act({ action: 'filter_types', target: 'none', p: 1 }, 'voglio vedere solo quelli')).toBeUndefined();
    });

    it('leaves the agent the questions and the ignored speech', () => {
      expect(act({ action: 'ask_agent', target: 'none', p: 1 })).toBeUndefined();
      expect(act({ action: 'ignore', target: 'none', p: 1 })).toBeUndefined();
    });
  });

  describe('decide', () => {
    const ask = (threshold: number, body?: Record<string, unknown>) => {
      if (body) decision(body);
      return decide.decide('text', tower, threshold);
    };

    it('acts on a sure pick, and not on an unsure one, which is still logged', async () => {
      expect((await ask(0.7, { action: 'go_to_node', target: key, p: 0.8 })).act).toEqual({ kind: 'node', tower: tower.id, key });
      const unsure = await ask(0.7, { action: 'go_to_node', target: key, p: 0.6 });
      expect(unsure.act).toBeUndefined();
      expect(unsure.log).toMatchObject({ action: 'go_to_node', target: key, p: 0.6, threshold: 0.7 });
    });

    it('ignores speech only when the model is sure it is noise', async () => {
      expect((await ask(0.7, { action: 'ignore', target: 'none', p: 0.85 })).ignore).toBeUndefined();
      expect((await ask(0.7, { action: 'ignore', target: 'none', p: 0.95 })).ignore).toBe(true);
    });

    it('gives nothing on a refusal, a failed request, or an answer without a probability', async () => {
      answer = () => new Response('{}', { status: 500 });
      expect(await decide.decide('text', tower, 0.7)).toEqual({});
      answer = () => Promise.reject(new TypeError('offline'));
      expect(await decide.decide('text', tower, 0.7)).toEqual({});
      expect(await ask(0.7, { action: 'overview' })).toEqual({});
    });
  });

  describe('handle with a decision', () => {
    it('selects the node the decision names, and cancels the agent', async () => {
      useVoice.setState({ decideAt: 0.7 });
      decision({ action: 'go_to_node', target: key, p: 0.9, model: 'd' });
      let chatSignal: AbortSignal | undefined;
      const sent = fetch;
      vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
        if (url.endsWith('/api/voice/chat')) chatSignal = init?.signal ?? undefined;
        return sent(url, init);
      });
      await useVoice.getState().hear('portami dove si uniscono le modifiche');
      expect(calls.filter((u) => u.endsWith('/api/voice/decide'))).toHaveLength(1);
      expect(calls.filter((u) => u.endsWith('/api/voice/chat'))).toHaveLength(1);
      expect(chatSignal?.aborted).toBe(true);
      expect(useStore.getState().selected).toBe(key);
      expect(useVoice.getState().did).not.toMatch(/No answer|Thinking/);
    });

    it('asks the agent when the decision is not sure', async () => {
      useVoice.setState({ decideAt: 0.7 });
      decision({ action: 'go_to_node', target: key, p: 0.3, model: 'd' });
      await useVoice.getState().hear('portami dove si uniscono le modifiche');
      expect(calls.some((u) => u.endsWith('/api/voice/chat'))).toBe(true);
      expect(useStore.getState().selected).toBeUndefined();
    });

    it('leaves a command the parser knows to the parser, with no decision asked', async () => {
      useVoice.setState({ decideAt: 0.7 });
      await useVoice.getState().hear('livello 2');
      expect(calls.some((u) => u.endsWith('/api/voice/decide'))).toBe(false);
      expect(useVoice.getState().did).toMatch(/^L02/);
    });

    it('opens the sub-tower of the named node only on a sure answer', async () => {
      const coder = tower.layers.flatMap((l) => l.nodes).find((n) => n.key === 'specialists.coder')!;
      useVoice.setState({ decideAt: 0.7 });
      decision({ action: 'enter_sub_tower', target: 'specialists.coder', p: 0.9, model: 'd' });
      await useVoice.getState().hear('mostrami la torre interna di questo nodo');
      expect(useStore.getState().stack).toContain(coder.tower);

      useStore.getState().openProject(useStore.getState().workspace!.projects[0]);
      decision({ action: 'enter_sub_tower', target: 'specialists.coder', p: 0.3, model: 'd' });
      await useVoice.getState().hear('mostrami la torre interna di questo nodo');
      expect(useStore.getState().stack).not.toContain(coder.tower);
    });

    it('asks no decision when the server has no decision model', async () => {
      useVoice.setState({ decideAt: undefined });
      decision({ action: 'go_to_node', target: key, p: 0.99, model: 'd' });
      await useVoice.getState().hear('portami dove si uniscono le modifiche');
      expect(calls.some((u) => u.endsWith('/api/voice/decide'))).toBe(false);
    });
  });
});
