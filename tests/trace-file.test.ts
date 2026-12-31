import { describe, expect, it } from 'vitest';
import { packJob, textHashes, unpackJob } from '../src/core/trace-file';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';

const HASH = 'a'.repeat(64);
const BODY = 'the body of a long text';
const MADE = 1_700_000_000_000;

function event(id: string, extra: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'person', kind: 'note', title: 'a note', start: MADE, end: MADE, failed: false, ...extra };
}

function job(events: TraceEvent[] = [event('e1')]): TraceJob {
  return { id: 'job-1', source: 'local', title: 'Job one', phases: [{ name: 'Plan', kind: 'plan', events }] };
}

function pack(j: TraceJob, full = true) {
  return packJob(j, { texts: { [HASH]: BODY }, full, from: 'me', made: MADE });
}

/** A file whose JSON skips packJob's checks, to show that unpackJob checks them too. */
async function raw(j: TraceJob): Promise<Uint8Array> {
  const json = JSON.stringify({ made: MADE, from: 'me', full: true, job: j, texts: {} });
  const body = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array([0x46, 0x54, 0x57, 0x52, 2, ...new Uint8Array(await new Response(body).arrayBuffer())]);
}

describe('trace file round trip', () => {
  it('keeps the texts an event refers to when the file is full', async () => {
    const j = job([event('e1', { text: { hash: HASH, size: BODY.length } })]);
    const out = await unpackJob(await pack(j));
    expect(out.made).toBe(MADE);
    expect(out.from).toBe('me');
    expect(out.full).toBe(true);
    expect(out.texts).toEqual({ [HASH]: BODY });
    expect(out.job.phases[0].events[0].text).toEqual({ hash: HASH, size: BODY.length });
  });

  it('leaves out the texts of a short file and keeps the reports', async () => {
    const report = { hash: HASH, size: BODY.length };
    const j = job([event('e1', { run: { agent: 'reviewer', calls: 0, rebuilt: false, inputs: [{ name: 'prompt', text: report }], steps: [], files: [], findings: [], report } })]);
    const out = await unpackJob(await pack(j, false));
    expect(out.full).toBe(false);
    expect(out.texts).toEqual({ [HASH]: BODY });
    expect(out.job.phases[0].events[0].run?.inputs).toEqual([]);
    expect(out.job.phases[0].events[0].run?.report).toEqual(report);
  });

  it('lists fewer texts for a short file than for a full one', () => {
    const prompt = 'c'.repeat(64);
    const report = 'd'.repeat(64);
    const run = { agent: 'reviewer', calls: 0, rebuilt: false, inputs: [{ name: 'prompt', text: { hash: prompt, size: 3 } }], steps: [], files: [], findings: [], report: { hash: report, size: 3 } };
    const j = job([event('e1', { run })]);
    expect(textHashes(j, true)).toEqual([prompt, report]);
    expect(textHashes(j, false)).toEqual([report]);
  });

  it('keeps the tokens and the limit of a model step, and opens a step without them', async () => {
    const call = { kind: 'call' as const, name: 'vendor-a/model-x', failed: false, start: MADE, end: MADE, tone: 'read' as const, cut: false, inputTokens: 900, cachedTokens: 300, outputTokens: 50, limited: true };
    const old = { kind: 'tool' as const, name: 'edit_file', failed: false, start: MADE, end: MADE, tone: 'edit' as const, cut: false };
    const out = await unpackJob(await pack(job([event('e1', { run: { agent: 'coder', calls: 1, rebuilt: false, inputs: [], steps: [call, old], files: [], findings: [] } })])));
    expect(out.job.phases[0].events[0].run?.steps).toEqual([call, old]);
  });

  it('keeps that a person asked for a run', async () => {
    const run = { agent: 'coder', calls: 0, rebuilt: false, askedBy: 'person' as const, inputs: [], steps: [], files: [], findings: [] };
    const out = await unpackJob(await pack(job([event('e1', { run })])));
    expect(out.job.phases[0].events[0].run?.askedBy).toBe('person');
  });

  it('keeps the tower the job ran in', async () => {
    const out = await unpackJob(await pack({ ...job(), tower: 'Flow Tower' }));
    expect(out.job.tower).toBe('Flow Tower');
  });

  it('cuts a tower name at 200 characters', async () => {
    const out = await unpackJob(await pack({ ...job(), tower: 'x'.repeat(250) }));
    expect(out.job.tower).toBe('x'.repeat(200));
  });

  it('opens a file that has no tower', async () => {
    const out = await unpackJob(await pack(job()));
    expect(out.job.tower).toBeUndefined();
  });

  it('refuses a tower that is not text', async () => {
    const bad = { ...job(), tower: 42 } as unknown as TraceJob;
    await expect(pack(bad)).rejects.toThrow();
  });

  it('redacts a secret in a text while packing', async () => {
    const secret = 'token sk-abcdefghijklmnop1234';
    const j = job([event('e1', { text: { hash: HASH, size: secret.length } })]);
    const out = await unpackJob(await packJob(j, { texts: { [HASH]: secret }, full: true, from: 'me', made: MADE }));
    expect(out.texts[HASH]).not.toContain('sk-abcdefghijklmnop1234');
    expect(out.texts[HASH]).toContain('[redacted]');
  });

  it('drops a field the file does not list, in both directions', async () => {
    const j = { ...job(), secretNote: 'do not send' } as TraceJob;
    const out = await unpackJob(await pack(j));
    expect(out.job).not.toHaveProperty('secretNote');
  });
});

describe('trace file refusals', () => {
  it('refuses a file that is not a timeline', async () => {
    await expect(unpackJob(new Uint8Array([1, 2, 3, 4, 2, 0]))).rejects.toThrow('This is not a timeline file.');
  });

  it('refuses a file made by a newer version', async () => {
    const bytes = await pack(job());
    bytes[4] = 3;
    await expect(unpackJob(bytes)).rejects.toThrow('made by a newer version');
  });

  it('refuses a file made by the old trial version 1', async () => {
    const bytes = await pack(job());
    bytes[4] = 1;
    await expect(unpackJob(bytes)).rejects.toThrow('old trial version (version 1)');
  });

  it('refuses a file over 40 MB', async () => {
    const bytes = new Uint8Array(40e6 + 1);
    bytes.set([0x46, 0x54, 0x57, 0x52, 2]);
    await expect(unpackJob(bytes)).rejects.toThrow('too large');
  });

  it('refuses a truncated file as damaged', async () => {
    const bytes = await pack(job());
    await expect(unpackJob(bytes.subarray(0, bytes.length - 10))).rejects.toThrow('damaged or incomplete');
  });

  it('refuses a file that unpacks to more than 100 MB, though it is small packed', { timeout: 30_000 }, async () => {
    const body = new Blob([new Uint8Array(101e6)]).stream().pipeThrough(new CompressionStream('gzip'));
    const gz = new Uint8Array(await new Response(body).arrayBuffer());
    await expect(unpackJob(new Uint8Array([0x46, 0x54, 0x57, 0x52, 2, ...gz]))).rejects.toThrow('too large');
  });

  it('refuses more than 5,000 events', async () => {
    const events = Array.from({ length: 5001 }, (_, i) => event(`e${i}`));
    await expect(unpackJob(await raw(job(events)))).rejects.toThrow('too large');
  });

  it('accepts 5,000 events', async () => {
    const events = Array.from({ length: 5000 }, (_, i) => event(`e${i}`));
    const out = await unpackJob(await pack(job(events)));
    expect(out.job.phases[0].events).toHaveLength(5000);
  });

  it('refuses more than 50,000 parts', async () => {
    const run = { agent: 'a', calls: 0, rebuilt: false, inputs: [], steps: [], files: Array.from({ length: 50001 }, () => 'f'), findings: [] };
    await expect(unpackJob(await raw(job([event('e1', { run })])))).rejects.toThrow('too large');
  });

  it('refuses a phase with no events', async () => {
    await expect(unpackJob(await raw(job([])))).rejects.toThrow('not a valid timeline');
  });

  it('refuses a job with no phases', async () => {
    const j = { ...job(), phases: [] };
    await expect(unpackJob(await raw(j))).rejects.toThrow('not a valid timeline');
  });

  it('gives each event the index of the phase that holds it', async () => {
    const j: TraceJob = { ...job(), phases: [
      { name: 'Plan', kind: 'plan', events: [event('e1', { phase: 5 })] },
      { name: 'Build', kind: 'work', events: [event('e2', { phase: 0 })] },
    ] };
    const out = await unpackJob(await pack(j));
    expect(out.job.phases.map((p) => p.events[0].phase)).toEqual([0, 1]);
  });

  it('refuses to save a job with more than 5,000 events', async () => {
    const events = Array.from({ length: 5001 }, (_, i) => event(`e${i}`));
    await expect(pack(job(events))).rejects.toThrow('too large');
  });

  it('refuses two events with one id', async () => {
    await expect(unpackJob(await pack(job([event('same'), event('same')])))).rejects.toThrow('(event ids)');
  });

  it('refuses an event that ends before it starts', async () => {
    const j = job([event('e1', { start: MADE, end: MADE - 1000 })]);
    await expect(unpackJob(await raw(j))).rejects.toThrow('not a valid timeline');
  });

  it('refuses a time before 1998', async () => {
    const j = job([event('e1', { start: 1, end: 1 })]);
    await expect(unpackJob(await raw(j))).rejects.toThrow('not a valid timeline');
  });

  it('opens a file that still carries fields the format dropped, and leaves them out', async () => {
    const run = {
      agent: 'reviewer',
      calls: 0,
      rebuilt: false,
      inputs: [],
      files: [],
      parentId: 'p1',
      findings: [{ id: 'f1', severity: 'high', what: 'x', laterEvent: 'e2' }],
      steps: [{ kind: 'call', name: 'read', failed: false, start: MADE, end: MADE, tone: 'read', untimed: true, cut: false }],
    };
    const legacy = { ...job([event('e1', { run: run as TraceRun })]), url: 'https://example.com/job' };
    const out = await unpackJob(await raw(legacy as TraceJob));
    expect(out.job).not.toHaveProperty('url');
    expect(out.job.phases[0].events[0].run?.findings[0]).not.toHaveProperty('laterEvent');
    expect(out.job.phases[0].events[0].run).not.toHaveProperty('parentId');
    expect(out.job.phases[0].events[0].run?.steps[0]).not.toHaveProperty('untimed');
  });

  it('refuses a javascript: url and accepts an https one', async () => {
    const bad = job([event('e1', { url: 'javascript:alert(1)' })]);
    await expect(unpackJob(await raw(bad))).rejects.toThrow('not a valid timeline');
    const good = job([event('e1', { url: 'https://example.com/x' })]);
    const out = await unpackJob(await pack(good));
    expect(out.job.phases[0].events[0].url).toBe('https://example.com/x');
  });

  it('refuses a hash that is not 64 hex digits', async () => {
    const j = job([event('e1', { text: { hash: 'xyz', size: 3 } })]);
    await expect(unpackJob(await raw(j))).rejects.toThrow('not a valid timeline');
  });
});

describe('trace file without prompts', () => {
  const refs = {
    input: { hash: 'b'.repeat(64), size: 17 },
    stepInput: { hash: 'c'.repeat(64), size: 17 },
    stepOutput: { hash: 'd'.repeat(64), size: 17 },
    model: { hash: 'e'.repeat(64), size: 17 },
  };
  const bodies = {
    [refs.input.hash]: 'run input body',
    [refs.stepInput.hash]: 'step input body',
    [refs.stepOutput.hash]: 'step output body',
    [refs.model.hash]: 'model text body',
  };
  const withAll = job([
    event('e1', {
      run: {
        agent: 'reviewer', calls: 1, rebuilt: false, inputs: [{ name: 'prompt', text: refs.input }], files: [], findings: [],
        steps: [{ kind: 'call', name: 'read', failed: false, start: MADE, end: MADE, tone: 'read', cut: false, input: refs.stepInput, output: refs.stepOutput }],
      },
    }),
    event('e2', { who: 'model', kind: 'answer', text: refs.model }),
  ]);

  it('keeps no check output in a short file, and keeps it in a full one', async () => {
    const log = { hash: 'f'.repeat(64), size: 17 };
    const check = job([event('e1', { who: 'script', kind: 'check', title: 'lint', failed: true, text: log })]);
    const short = await unpackJob(await packJob(check, { texts: { [log.hash]: 'lint failed here' }, full: false, from: 'me', made: MADE }));
    expect(short.job.phases[0].events[0].text).toBeUndefined();
    const full = await unpackJob(await packJob(check, { texts: { [log.hash]: 'lint failed here' }, full: true, from: 'me', made: MADE }));
    expect(full.job.phases[0].events[0].text).toEqual(log);
  });

  it('says too large for too many events before it looks at each event', async () => {
    const events = Array.from({ length: 5001 }, (_, i) => ({ ...event(`e${i}`), start: 1, end: 1 }));
    await expect(unpackJob(await raw(job(events)))).rejects.toThrow('too large');
  });

  it('keeps no input, output or model text in a short file', async () => {
    const out = await unpackJob(await packJob(withAll, { texts: bodies, full: false, from: 'me', made: MADE }));
    const json = JSON.stringify(out);
    for (const { hash } of Object.values(refs)) expect(json).not.toContain(hash);
    for (const body of Object.values(bodies)) expect(json).not.toContain(body);
  });

  it('keeps all four references and bodies in a full file', async () => {
    const out = await unpackJob(await packJob(withAll, { texts: bodies, full: true, from: 'me', made: MADE }));
    const json = JSON.stringify(out);
    for (const { hash } of Object.values(refs)) expect(json).toContain(hash);
    for (const body of Object.values(bodies)) expect(json).toContain(body);
  });
});
