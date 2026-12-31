import { describe, expect, it } from 'vitest';
import type { TraceEventRow, TraceRunRow } from '../src/core/trace';
import { plainEvent, runEvent } from '../src/core/trace-run';

const run = (over: Partial<TraceRunRow> = {}): TraceRunRow => ({
  id: 'coder-1',
  source: 'squad',
  tower: null,
  project: 'flow-tower',
  job: '525',
  phase: 'write',
  agent: 'coder',
  model: 'vendor-a/model-x',
  node: 'specialists.coder',
  commitSha: null,
  parentId: null,
  configHash: null,
  started: 1000,
  ended: 5000,
  outcome: 'finish',
  mode: 'loop',
  cost: 0.002,
  promptTokens: 100,
  cachedTokens: 40,
  outputTokens: 20,
  ...over,
});

const row = (over: Partial<TraceEventRow>): TraceEventRow => ({
  id: 'e-1',
  source: 'squad',
  tower: null,
  runId: 'coder-1',
  project: 'flow-tower',
  job: '525',
  phase: 'write',
  kind: 'call',
  name: 'vendor-a/model-x',
  started: 1100,
  ended: 1900,
  status: 'ok',
  data: { cost: 0.002 },
  input: null,
  output: null,
  ...over,
});

describe('a run row becomes one model event with its steps', () => {
  it('a call keeps its tokens and whether the model hit its output limit', () => {
    const events = [
      row({ id: 'a', started: 1100, ended: 1500, data: { promptTokens: 900, cachedTokens: 300, outputTokens: 50, finishReason: 'length' } }),
      row({ id: 'b', started: 1500, ended: 1800, data: { promptTokens: 950, cachedTokens: 900, outputTokens: 20, finishReason: 'stop' } }),
      row({ id: 'c', started: 1800, ended: 1900, data: {} }),
      row({ id: 't', kind: 'tool', name: 'edit_file', started: 1900, ended: 2100, data: { promptTokens: 1 } }),
    ];
    const steps = runEvent(run(), events, 9000).run?.steps;
    expect(steps).toEqual([
      { kind: 'call', name: 'vendor-a/model-x', failed: false, start: 1100, end: 1500, tone: 'read', cut: false, inputTokens: 900, cachedTokens: 300, outputTokens: 50, limited: true },
      { kind: 'call', name: 'vendor-a/model-x', failed: false, start: 1500, end: 1800, tone: 'read', cut: false, inputTokens: 950, cachedTokens: 900, outputTokens: 20, limited: false },
      { kind: 'call', name: 'vendor-a/model-x', failed: false, start: 1800, end: 1900, tone: 'read', cut: false },
      { kind: 'tool', name: 'edit_file', failed: false, start: 1900, end: 2100, tone: 'edit', cut: false },
    ]);
  });

  it('a full run reports its calls, its tools as steps and its finish as the report', () => {
    const events = [
      row({ id: 'c', kind: 'call', started: 1100, ended: 1900 }),
      row({ id: 't', kind: 'tool', name: 'edit_file', started: 1900, ended: 2100, data: { target: 'src/a.ts' } }),
      row({ id: 'r', kind: 'report', name: 'coder', started: 2100, ended: 2100, output: { hash: 'h', size: 4 }, data: null }),
    ];
    const e = runEvent(run(), events, 9000);
    expect(e).toMatchObject({ id: 'coder-1', kind: 'run', who: 'model', title: 'coder: write', start: 1000, end: 5000, failed: false });
    expect(e.run).toMatchObject({ agent: 'coder', calls: 1, rebuilt: false, files: ['src/a.ts'], cost: 0.002, inputTokens: 100 });
    expect(e.run?.steps).toMatchObject([
      { kind: 'call', name: 'vendor-a/model-x', failed: false, cut: false },
      { kind: 'tool', name: 'edit_file', tone: 'edit', target: 'src/a.ts' },
    ]);
    expect(e.run?.report).toEqual({ hash: 'h', size: 4 });
  });

  it('a run with no end row ends at its last event', () => {
    const e = runEvent(run({ ended: null, outcome: null }), [row({ id: 'c', started: 1100, ended: 2600 })], 2700);
    expect(e).toMatchObject({ end: 2600, failed: false });
  });

  it('a run with no outcome and no end, last seen over an hour ago, is failed with no end recorded', () => {
    const e = runEvent(run({ ended: null, outcome: null }), [row({ id: 'c', started: 1100, ended: 2600 })], 2600 + 3_600_001);
    expect(e).toMatchObject({ failed: true, run: { outcome: 'no end recorded' } });
  });

  it('a run with no outcome and no end, last seen within the hour, is still running', () => {
    const e = runEvent(run({ ended: null, outcome: null }), [row({ id: 'c', started: 1100, ended: 2600 })], 2600 + 3_600_000);
    expect(e.failed).toBe(false);
    expect(e.run?.outcome).toBeUndefined();
  });

  it('maps a finding severity word to medium, low or high, and a missing or unknown one to high', () => {
    const severities = ['medium', 'Med', 'low', 'critical', 'P0', undefined];
    const events = severities.map((severity, i) => row({ id: `f${i}`, kind: 'finding', name: `a${i}.ts`, data: { what: 'x', severity } }));
    const e = runEvent(run(), events, 9000);
    expect(e.run?.findings.map((f) => f.severity)).toEqual(['medium', 'medium', 'low', 'high', 'high', 'high']);
  });

  it('a run whose outcome is not finish is failed', () => {
    expect(runEvent(run({ outcome: 'http-error' }), [], 9000)).toMatchObject({ failed: true });
  });

  it('a rebuilt run is marked rebuilt and takes its call count from the import row', () => {
    const events = [
      row({ id: 'i', kind: 'import', name: null, data: { calls: 7 } }),
      row({ id: 'c', kind: 'call', data: { imported: true, cut: true } }),
    ];
    const e = runEvent(run(), events, 9000);
    expect(e.run).toMatchObject({ rebuilt: true, calls: 7 });
    expect(e.run?.steps[0]).toMatchObject({ cut: true });
  });

  it('a failed tool step is failed, and the run is still a model event', () => {
    const e = runEvent(run(), [row({ id: 't', kind: 'tool', name: 'read_file', status: 'error', data: { target: 'missing.txt' } })], 9000);
    expect(e.run?.steps[0]).toMatchObject({ kind: 'tool', failed: true, target: 'missing.txt' });
  });

  it('a tool row that says its tone is an edit in the files of its run, whatever its name', () => {
    const events = [row({ id: 't', kind: 'tool', name: 'Patch', started: 1900, ended: 2100, data: { target: 'src/b.ts', tone: 'edit' } })];
    const e = runEvent(run(), events, 9000);
    expect(e.run?.steps[0]).toMatchObject({ tone: 'edit' });
    expect(e.run?.files).toEqual(['src/b.ts']);
  });
});

describe('a run says when a person started it', () => {
  it('is asked by a person when its input row says so, and not otherwise', () => {
    const asked = runEvent(run(), [row({ id: 'i', kind: 'input', name: 'prompt', data: { who: 'person' }, input: { hash: 'h', size: 4 } })], 9000);
    const sub = runEvent(run(), [row({ id: 'i', kind: 'input', name: 'prompt', data: null, input: { hash: 'h', size: 4 } })], 9000);
    expect(asked.run?.askedBy).toBe('person');
    expect(sub.run?.askedBy).toBeUndefined();
  });
});

describe('a plain event takes its who, link and failure from its row', () => {
  it('a decision is a person, and a check with error status is a failed script', () => {
    expect(plainEvent(row({ kind: 'decision', name: 'go on', data: null }))).toMatchObject({ who: 'person', title: 'go on' });
    expect(plainEvent(row({ kind: 'check', status: 'error', data: null }))).toMatchObject({ who: 'script', failed: true });
  });

  it('data that is a string gives no fields and the kind default for who', () => {
    expect(plainEvent(row({ kind: 'decision', data: 'just text' }))).toMatchObject({ who: 'person', step: undefined, url: undefined });
  });

  it('a person comment with an https link keeps the link', () => {
    const e = plainEvent(row({ kind: 'comment', data: { who: 'person', note: 'see it', url: 'https://example.com/issue/9' } }));
    expect(e).toMatchObject({ who: 'person', note: 'see it', url: 'https://example.com/issue/9' });
  });

  it('a decision titles itself by its outcome and its note is the reason', () => {
    const e = plainEvent(row({ kind: 'decision', name: 'finding-7', status: 'fixed', data: { reason: 'patched in the parser' } }));
    expect(e).toMatchObject({ title: 'Objection fixed', note: 'patched in the parser' });
  });

  it('a javascript: link is left out', () => {
    expect(plainEvent(row({ kind: 'comment', data: { url: 'javascript:alert(1)' } })).url).toBeUndefined();
  });
});
