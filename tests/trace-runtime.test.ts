import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { repeats, rereads, runTimes } from '../src/app/trace/runTime';

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone: 'read', cut: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function runEvent(id: string, r: Partial<TraceRun> = {}, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: 0, end: 20, failed: false, run: run(r), ...over };
}

describe('runTimes', () => {
  it('counts time covered by a call and a tool as tools, and the rest of the run as other', () => {
    const calls = step({ kind: 'call', name: 'model', tone: 'read', start: 0, end: 10 });
    const tool = step({ kind: 'tool', name: 'bash', tone: 'edit', start: 5, end: 15 });
    const { rows } = runTimes([runEvent('a', { steps: [calls, tool] })]);
    expect(rows).toEqual([{ agent: 'coder', total: 20, model: 5, tools: 10, other: 5 }]);
  });

  it('leaves a rebuilt run out and counts it', () => {
    const { rows, leftOut } = runTimes([runEvent('a', { rebuilt: true, steps: [step({ end: 4 })] })]);
    expect(rows).toEqual([]);
    expect(leftOut).toBe(1);
  });

  it('leaves a run with no timed step out and counts it, next to a timed run that is kept', () => {
    const events = [runEvent('a', { steps: [] }), runEvent('b', { steps: [step({ start: 0, end: 4 })] })];
    const { rows, leftOut } = runTimes(events);
    expect(rows).toEqual([{ agent: 'coder', total: 20, model: 0, tools: 4, other: 16 }]);
    expect(leftOut).toBe(1);
  });
});

describe('rereads', () => {
  it('lists a file that two runs read, with its runs and reads', () => {
    const events = [
      runEvent('a', { steps: [step({ target: 'src/a.ts' }), step({ target: 'src/a.ts' })] }),
      runEvent('b', { steps: [step({ target: 'src/a.ts' })] }),
    ];
    const { files, rows } = rereads(events);
    expect(files).toBe(1);
    expect(rows).toEqual([{ file: 'src/a.ts', runs: 2, reads: 3, events: ['a', 'b'] }]);
  });

  it('does not list a file read twice by one run', () => {
    const events = [runEvent('a', { steps: [step({ target: 'src/a.ts' }), step({ target: 'src/a.ts' })] })];
    expect(rereads(events)).toEqual({ files: 0, rows: [] });
  });
});

describe('repeats', () => {
  it('counts a tool call repeating one with the same name and input in the same run', () => {
    const input = { hash: 'h1' };
    const events = [runEvent('a', { steps: [step({ input }), step({ input })] })];
    expect(repeats(events)).toEqual({ extra: 1, total: 2, events: ['a'] });
  });

  it('does not count the same check run twice as a repeat', () => {
    const check = step({ name: 'test', tone: 'check', input: { hash: 'h1' } });
    const events = [runEvent('a', { steps: [check, check] })];
    expect(repeats(events)).toEqual({ extra: 0, total: 0, events: [] });
  });
});
