import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceFinding, TracePhase, TraceRun } from '../src/core/trace';
// The store reads location when it loads, so stub it before the chart imports it.
vi.stubGlobal('location', { search: '' });
const { RoundsChart } = await import('../src/app/trace/board/RoundsChart');

function run(agent: string, over: Partial<TraceRun> = {}): TraceRun {
  return { agent, calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: 0, end: 60e3, failed: false, ...over };
}

function review(n: number, events: TraceEvent[]): TracePhase {
  return { name: `Review ${n}`, kind: 'review', events };
}

function render(phases: TracePhase[]): string {
  return renderToStaticMarkup(createElement(RoundsChart, { phases, onPick: () => undefined }));
}

const dropped: TraceFinding = {
  id: 'd',
  severity: 'high',
  what: 'missing guard',
  file: 'src/a.ts',
  outcome: 'dropped',
  reason: 'covered by the parser',
};

describe('RoundsChart', () => {
  it('shows the last six of eight rounds and says so in the note', () => {
    const phases = Array.from({ length: 8 }, (_, i) => review(i + 1, [event(`r${i}`, { run: run('reviewer', { verdict: 'approve', cost: 0.1 }) })]));
    const html = render(phases);
    expect(html).toContain('The last 6 of 8 rounds.');
    expect(html).toContain('Review 3');
    expect(html).not.toContain('Review 2<');
    expect(html).toContain('no objection');
  });

  it('marks a round whose answer was lost with its count and no objection', () => {
    const html = render([review(1, [event('lost', { failed: true, run: run('reviewer', { cost: 0.2 }) })])]);
    expect(html).toContain('1 answer lost');
    expect(html).toContain('no objection');
  });

  it('gives a dropped objection its reason in the tip of its circle', () => {
    const html = render([review(1, [event('d', { run: run('reviewer', { verdict: 'changes', cost: 0.3, findings: [dropped] }) })])]);
    expect(html).toContain('high, src/a.ts: missing guard · Dropped: covered by the parser');
    expect(html).toContain('none fixed');
  });

  it('renders nothing when no phase is a review', () => {
    const work: TracePhase = { name: 'Work', kind: 'work', events: [event('w', { run: run('coder', { cost: 1 }) })] };
    expect(render([work])).toBe('');
  });
});
