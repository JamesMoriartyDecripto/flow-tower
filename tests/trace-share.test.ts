import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceJob } from '../src/core/trace';
import { unpackJob } from '../src/core/trace-file';
import { savedLine } from '../src/app/trace/opened';
import { useTrace } from '../src/app/trace/store';
import { textOf } from '../src/app/trace/texts';
import { timelineBytes } from '../src/app/trace/Share';

const MADE = Date.UTC(2025, 11, 26);
const HASH = 'b'.repeat(64);
const LOCAL = 'd'.repeat(64);

function job(id: string, hash?: string): TraceJob {
  const run = hash === undefined ? undefined : { agent: 'Dev', calls: 1, rebuilt: false, inputs: [{ name: 'prompt', text: { hash, size: 3 } }], steps: [], files: [], findings: [] };
  const event = { id: `${id}-e`, phase: 0, who: 'model' as const, kind: 'run', title: 'Run', start: MADE, end: MADE + 1000, failed: false, run };
  return { id, source: 'squad', title: `Job ${id}`, phases: [{ name: 'Plan', kind: 'plan', events: [event] }] };
}

function file(id: string, texts: Record<string, string> = {}, hash?: string) {
  return { job: job(id, hash), from: 'Ada', made: MADE, texts };
}

beforeEach(() => {
  useTrace.setState(useTrace.getInitialState(), true);
  vi.unstubAllGlobals();
});

describe('trace store: jobs opened from a file', () => {
  it('opens a file as the shown job and lists it as opened', () => {
    useTrace.getState().openFile(file('f1'));
    const state = useTrace.getState();
    expect(state.job?.id).toBe('f1');
    expect(state.opened.map((o) => o.job.id)).toEqual(['f1']);
  });

  it('keeps one entry when the same file is opened twice', () => {
    useTrace.getState().openFile(file('f1'));
    useTrace.getState().openFile(file('f1'));
    expect(useTrace.getState().opened).toHaveLength(1);
  });

  it('removes an opened job, and clears the shown job when it was the one shown', () => {
    useTrace.getState().openFile(file('f1'));
    useTrace.getState().openFile(file('f2'));
    const [first] = useTrace.getState().opened;
    useTrace.getState().removeOpened(first.job);
    const state = useTrace.getState();
    expect(state.opened.map((o) => o.job.id)).toEqual(['f2']);
    expect(state.job?.id).toBe('f2');

    useTrace.getState().removeOpened(state.job as TraceJob);
    expect(useTrace.getState().job).toBeUndefined();
    expect(useTrace.getState().opened).toEqual([]);
  });

  it('says who saved an opened file and when, in the day of the save', () => {
    expect(savedLine({ job: job('f1'), from: 'Ada', made: MADE, texts: {} })).toBe('From Ada, saved 26 Dec');
  });

  it('says only when it was saved when the file has no name', () => {
    expect(savedLine({ job: job('f1'), from: '', made: MADE, texts: {} })).toBe('Saved 26 Dec');
  });
});

describe('trace share: texts by where the job came from', () => {
  it('saves an opened job again with the texts it carries, asking the server for none', async () => {
    const fetch = vi.fn(async () => new Response('from the server'));
    vi.stubGlobal('fetch', fetch);
    useTrace.getState().openFile(file('f1', { [HASH]: 'the prompt' }, HASH));
    const bytes = await timelineBytes(useTrace.getState().job as TraceJob, true, 'Bo');
    const out = await unpackJob(bytes);
    expect(out.texts).toEqual({ [HASH]: 'the prompt' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a text the file left out absent, even when it is referred to', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    useTrace.getState().openFile({ job: job('f1', HASH), from: 'Ada', made: MADE, texts: {} });
    const out = await unpackJob(await timelineBytes(useTrace.getState().job as TraceJob, true, 'Bo'));
    expect(out.texts).toEqual({});
  });

  it('does not let a file that declares a local text change what the local job shows', async () => {
    const fetch = vi.fn(async () => new Response('the local prompt'));
    vi.stubGlobal('fetch', fetch);
    useTrace.getState().openFile(file('f1', { [LOCAL]: 'a false prompt' }, LOCAL));
    await expect(textOf(LOCAL)).resolves.toBe('the local prompt');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
