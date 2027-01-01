import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { TourDeps } from '../src/app/voice/tour';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
const { execute, NOT_UNDERSTOOD } = await import('../src/app/voice/actions');
const { useStore } = await import('../src/app/store');

const { workspace: ws } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
const squad = ws.towers['dev-squad/dev-squad.tower.yaml'];
const deps = { stop: () => undefined, tour: {} as TourDeps };

function reset(selected?: string) {
  useStore.setState({ workspace: ws, stack: [squad.id], owners: [], library: false, selected, focusedLayer: undefined, file: undefined });
}

describe('voice enter (#598)', () => {
  beforeEach(() => reset());

  it('asks for a node when none is named or selected', () => {
    expect(execute({ kind: 'enter' }, deps)).toBe('Select a node, or name it');
    expect(useStore.getState().stack).toEqual([squad.id]);
  });

  it('refuses a named key that is not in the tower', () => {
    expect(execute({ kind: 'enter', node: 'nowhere.nothing' }, deps)).toBe(NOT_UNDERSTOOD);
    expect(useStore.getState().stack).toEqual([squad.id]);
  });

  it('selects and focuses a named node with no sub-tower, and stays on the tower', () => {
    expect(execute({ kind: 'enter', node: 'intake.triage' }, deps)).toBe('Triage has no sub-tower');
    expect(useStore.getState().stack).toEqual([squad.id]);
    expect(useStore.getState().selected).toBe('intake.triage');
    expect(useStore.getState().focusedLayer).toBe(0);
  });

  it('enters the named sub-tower and records the node it was entered from', () => {
    reset('intake.triage');
    expect(execute({ kind: 'enter', node: 'specialists.coder' }, deps)).toBe('Runner loop');
    const { stack, owners, selected } = useStore.getState();
    expect(stack).toHaveLength(2);
    expect(stack[1]).toContain('runner-loop');
    expect(owners[1]).toBe('specialists.coder');
    expect(selected).toBeUndefined();
  });

  it('enters the selected sub-tower when no node is named', () => {
    reset('specialists.coder');
    expect(execute({ kind: 'enter' }, deps)).toBe('Runner loop');
    expect(useStore.getState().stack).toHaveLength(2);
    expect(useStore.getState().owners[1]).toBe('specialists.coder');
  });

  it('closes the library when it enters a sub-tower', () => {
    reset('specialists.coder');
    useStore.setState({ library: true });
    execute({ kind: 'enter' }, deps);
    expect(useStore.getState().library).toBe(false);
  });

  it('keeps the selected node with no sub-tower and does not enter anything', () => {
    reset('intake.triage');
    expect(execute({ kind: 'enter' }, deps)).toBe('Triage has no sub-tower');
    expect(useStore.getState().stack).toEqual([squad.id]);
    expect(useStore.getState().selected).toBe('intake.triage');
  });
});
