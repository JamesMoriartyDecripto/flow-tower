import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceJob } from '../src/core/trace';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
const { runTraceTool } = await import('../src/app/voice/trace-tools');
const { useTrace } = await import('../src/app/trace/store');

const event = (id: string, title: string, start: number, failed = false) => ({
  id,
  title,
  who: 'coder',
  kind: 'step',
  start,
  end: start + 1000,
  failed,
});

const job = {
  id: 'job-1',
  title: 'Flow Tower #529',
  phases: [
    { name: 'Build', kind: 'work', events: [event('e1', 'Write tools', 0), event('e2', 'Write tests', 2000)] },
    { name: 'Review', kind: 'review', events: [event('e3', 'Check the tools', 4000, true)] },
  ],
} as unknown as TraceJob;

const parse = (text: string) => JSON.parse(text) as Record<string, unknown>;

beforeEach(() => {
  useTrace.setState({ job, jobs: [], opened: [], phase: undefined, event: undefined });
});

afterEach(() => {
  vi.unstubAllGlobals();
  useTrace.setState({ job: undefined, jobs: [], opened: [], phase: undefined, event: undefined });
});

describe('Trace voice tools', () => {
  it('moves the Trace store to a phase named by the user', async () => {
    const reply = parse(await runTraceTool('trace_phase', { phase: 'review' }));
    expect(reply.number).toBe(2);
    expect(useTrace.getState().phase).toBe(1);
  });

  it('reports the open event when no number is given', async () => {
    await runTraceTool('trace_event', { event: 3 });
    const reply = parse(await runTraceTool('trace_event', {}));
    expect(reply.number).toBe(3);
    expect(reply.title).toBe('Check the tools');
  });

  it('answers every figures topic for the open job', async () => {
    for (const topic of ['time', 'cost', 'reviews', 'files', 'tools', 'problems']) {
      const reply = parse(await runTraceTool('trace_figures', { topic }));
      expect(reply.error, topic).toBeUndefined();
      expect(reply.topic).toBe(topic);
    }
  });

  it('lists the failed event under problems', async () => {
    const reply = parse(await runTraceTool('trace_figures', { topic: 'problems' }));
    expect(JSON.stringify(reply)).toContain('Check the tools');
  });

  it('refuses an unknown phase and lists the phases', async () => {
    const reply = parse(await runTraceTool('trace_phase', { phase: 'deploy' }));
    expect(String(reply.error)).toContain('Build');
    expect(String(reply.error)).toContain('Review');
  });

  it('refuses every tool but trace_jobs when no job is open', async () => {
    useTrace.setState({ job: undefined });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [] }))));
    expect(parse(await runTraceTool('trace_overview', {})).error).toMatch(/No job is open/);
    expect(parse(await runTraceTool('trace_phase', { phase: 1 })).error).toMatch(/No job is open/);
    expect(parse(await runTraceTool('trace_jobs', {}))).toHaveProperty('jobs');
  });

  it('lists the recorded jobs numbered from 1, newest first', async () => {
    const summary = { source: 'local', project: 'flow-tower', job: '529', start: 2, end: 3, runs: 4, cost: 1.5, failed: 0 };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [summary] }))));
    useTrace.setState({ jobs: [] });
    const reply = parse(await runTraceTool('trace_jobs', {}));
    expect(reply.jobs).toEqual([
      { number: 1, label: 'flow-tower #529', start: 2, runs: 4, cost: 1.5, failed: 0 },
    ]);
  });
});
