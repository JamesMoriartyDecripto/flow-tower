import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { ResolvedNode, Workspace } from '../src/core/types';

/** The files and links a node offers the voice agent: the same list the Files tab shows (#518). */
describe('voice node files and links (#518)', () => {
  let run: typeof import('../src/app/voice/tools').runTool;
  let runToolAsync: typeof import('../src/app/voice/tools').runToolAsync;
  let runItsFile: typeof import('../src/app/voice/referents').runItsFile;
  let useStore: typeof import('../src/app/store').useStore;
  const call = (name: string, args: Record<string, unknown> = {}) => JSON.parse(run(name, args));

  /** Sets the node's files, resources and optional files on the loaded tower, then puts the tower on screen. */
  function place(ws: Workspace, key: string, patch: Partial<ResolvedNode>) {
    const node = ws.towers[ws.projects[0]].layers.flatMap((l) => l.nodes).find((n) => n.key === key)!;
    Object.assign(node, patch);
    useStore.getState().setWorkspace(ws);
    useStore.getState().select(key);
  }

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('window', new EventTarget());
    ({ useStore } = await import('../src/app/store'));
    ({ runTool: run, runToolAsync } = await import('../src/app/voice/tools'));
    ({ runItsFile } = await import('../src/app/voice/referents'));
  });

  it('lists a url resource under links and a path resource under files', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    place(workspace, 'intake.triage', {
      files: [],
      missingOptional: [],
      resources: [
        { kind: 'dashboard', label: 'Status page', url: 'https://status.example.com/triage' },
        { kind: 'log', label: 'Run log', path: 'logs/triage.log' },
      ],
    });
    const r = call('node_files', { node: 'intake.triage' });
    expect(r.files).toEqual([{ number: 1, path: 'logs/triage.log' }]);
    expect(r.links).toEqual([{ label: 'Status page', kind: 'dashboard', url: 'https://status.example.com/triage' }]);
    expect(call('node_info', { node: 'intake.triage' })).toMatchObject({ links: 1 });
  });

  it('marks only a missing optional path as not generated yet', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    place(workspace, 'intake.triage', { files: ['roles/triage.md', 'out/report.md'], missingOptional: ['out/report.md'], resources: [] });
    const r = call('node_files', { node: 'intake.triage' });
    expect(r.files).toEqual([
      { number: 1, path: 'roles/triage.md' },
      { number: 2, path: 'out/report.md', not_generated_yet: true },
    ]);
    expect(r.links).toEqual([]);
  });

  it('refuses a file number on a links-only node and names the links', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    place(workspace, 'intake.triage', {
      files: [],
      missingOptional: [],
      resources: [{ kind: 'dashboard', label: 'Status page', url: 'https://status.example.com/triage' }],
    });
    const expected = 'The node has 0 file(s) and 1 link(s). Links open in the browser when the user clicks them in the Files tab.';
    expect(call('open_file', { node: 'intake.triage', index: 1 })).toEqual({ error: expected });
    expect(JSON.parse(await runToolAsync('read_file', { node: 'intake.triage', index: 1 }))).toEqual({ error: expected });
  });

  it('names the link of a links-only node in its files caption', async () => {
    const seen: unknown[] = [];
    const onTab = (e: Event) => seen.push((e as CustomEvent<unknown>).detail);
    window.addEventListener('flow-tower:tab', onTab);
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    place(workspace, 'intake.triage', {
      files: [],
      missingOptional: [],
      resources: [{ kind: 'dashboard', label: 'Status page', url: 'https://status.example.com/triage' }],
    });
    expect(runItsFile(0)).toBe('Triage: 1 link in the Files tab: Status page');
    return new Promise<void>((done) => setTimeout(() => {
      window.removeEventListener('flow-tower:tab', onTab);
      expect(seen).toEqual(['files']);
      done();
    }, 20));
  });

  it('says a node with neither files nor links has no files', async () => {
    // Set on purpose: the empty node must still say "no files", not list links.
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    place(workspace, 'intake.triage', { files: [], missingOptional: [], resources: [] });
    expect(runItsFile(0)).toBe('Triage has no files');
    expect(JSON.parse(await runToolAsync('read_file', { node: 'intake.triage', index: 1 }))).toEqual({ error: 'The node has 0 file(s) and 0 link(s). Links open in the browser when the user clicks them in the Files tab.' });
  });
});
