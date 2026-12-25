import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedTower } from '../src/core/types';
import { loadLibrary } from '../src/core/loader';

/** A tower with the given layers; each node is [key, label]. Only what mentioned() reads is filled in. */
const tower = (layers: { title: string; nodes: [string, string][] }[]) => ({
  layers: layers.map((l, i) => ({ index: i, title: l.title, nodes: l.nodes.map(([key, label]) => ({ key, label })) })),
}) as unknown as ResolvedTower;

describe('mentioned(): what a sentence names on the tower (#518)', () => {
  let mentioned: typeof import('../src/app/voice/follow').mentioned;
  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    ({ mentioned } = await import('../src/app/voice/follow'));
  });

  const t = tower([
    { title: 'Intake', nodes: [['0.0', 'Triage'], ['0.1', 'Lead']] },
    { title: 'Specialists', nodes: [['1.0', 'Coder'], ['1.1', 'Triage Bot']] },
    { title: 'Gate', nodes: [['2.0', 'Lead']] },
  ]);

  it('finds a node label written exactly', () => {
    expect(mentioned('Il Coder scrive il codice.', t)).toEqual({ node: '1.0' });
  });

  it('does not match a label in lower case', () => {
    expect(mentioned('il coder scrive il codice.', t)).toBeUndefined();
  });

  it('does not match a label inside a longer word', () => {
    expect(mentioned('Il Coders scrive il codice.', t)).toBeUndefined();
    expect(mentioned('XCoder scrive il codice.', t)).toBeUndefined();
  });

  it('counts an accented letter as a word character', () => {
    expect(mentioned('Il Triage è qui.', t)).toEqual({ node: '0.0' });
    expect(mentioned('Il Triageé è qui.', t)).toBeUndefined();
    const accented = tower([{ title: 'Uno', nodes: [['0.0', 'Ré']] }]);
    expect(mentioned('Ré è qui.', accented)).toEqual({ node: '0.0' });
    expect(mentioned('Réé è qui.', accented)).toBeUndefined();
  });

  it('takes the longer name when two start at the same place', () => {
    expect(mentioned('Triage Bot risponde.', t)).toEqual({ node: '1.1' });
  });

  it('takes the earliest name in the sentence', () => {
    expect(mentioned('Prima il Coder, poi il Triage.', t)).toEqual({ node: '1.0' });
  });

  it('resolves a label several nodes share to the one in the focused layer, or to none', () => {
    expect(mentioned('Lead decide.', t, 2)).toEqual({ node: '2.0' });
    expect(mentioned('Lead decide.', t, 0)).toEqual({ node: '0.1' });
    expect(mentioned('Lead decide.', t)).toBeUndefined();
  });

  it('names a layer by its title only when the sentence names no node', () => {
    expect(mentioned('Lo strato Gate chiude il flusso.', t)).toEqual({ layer: 2 });
    expect(mentioned('Lo Specialists lavora con il Coder.', t)).toEqual({ node: '1.0' });
  });
});

describe('followSentence(): the screen follows the explanation (#518)', () => {
  let followSentence: typeof import('../src/app/voice/follow').followSentence;
  let useStore: typeof import('../src/app/store').useStore;
  let coder: string;

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('window', new EventTarget());
    useStore = (await import('../src/app/store')).useStore;
    ({ followSentence } = await import('../src/app/voice/follow'));
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    useStore.getState().setWorkspace(workspace);
    const top = workspace.towers[useStore.getState().stack.at(-1)!];
    coder = top.layers[2].nodes.find((n) => n.label === 'Coder')!.key;
  });

  beforeEach(() => {
    useStore.setState({ selected: undefined, focusedLayer: undefined });
  });

  it('selects a named node and focuses its layer after layer_nodes', () => {
    followSentence('Il Coder scrive il codice.', ['layer_nodes']);
    expect(useStore.getState().selected).toBe(coder);
    expect(useStore.getState().focusedLayer).toBe(2);
  });

  it('does nothing after node_info alone', () => {
    followSentence('Il Coder scrive il codice.', ['node_info']);
    expect(useStore.getState().selected).toBeUndefined();
    expect(useStore.getState().focusedLayer).toBeUndefined();
  });

  it('does nothing when select_node already chose', () => {
    followSentence('Il Coder scrive il codice.', ['layer_nodes', 'select_node']);
    expect(useStore.getState().selected).toBeUndefined();
    expect(useStore.getState().focusedLayer).toBeUndefined();
  });
});
