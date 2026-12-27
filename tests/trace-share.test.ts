import { beforeEach, describe, expect, it } from 'vitest';
import type { TraceJob } from '../src/core/trace';
import { savedLine } from '../src/app/trace/opened';
import { useTrace } from '../src/app/trace/store';
import { fileTextOf } from '../src/app/trace/texts';

const MADE = Date.UTC(2025, 11, 26);
const HASH = 'b'.repeat(64);

function job(id: string): TraceJob {
  return { id, source: 'squad', title: `Job ${id}`, phases: [{ name: 'Plan', kind: 'plan', events: [] }] };
}

function file(id: string, texts: Record<string, string> = {}) {
  return { job: job(id), from: 'Ada', made: MADE, texts };
}

beforeEach(() => {
  useTrace.setState(useTrace.getInitialState(), true);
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

  it('gives the texts the file carries, and nothing for a text the file left out', () => {
    useTrace.getState().openFile(file('f1', { [HASH]: 'the prompt' }));
    expect(fileTextOf(HASH)).toBe('the prompt');
    expect(fileTextOf('c'.repeat(64))).toBeUndefined();
  });

  it('says who saved an opened file and when, in the day of the save', () => {
    expect(savedLine({ job: job('f1'), from: 'Ada', made: MADE })).toBe('From Ada, saved 26 Dec');
  });
});
