import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
// The store reads location when it loads, so stub it before Analysis imports it.
vi.stubGlobal('location', { search: '' });
const { AnalysisPanel } = await import('../src/app/trace/Analysis');

const MIN = 60e3;

function run(agent: string, over: Partial<TraceRun> = {}): TraceRun {
  return { agent, calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function jobWith(events: TraceEvent[]): TraceJob {
  return { id: 'job', source: 'squad', phases: [{ name: 'Work', kind: 'work', events }] };
}

function render(job: TraceJob, focused: TraceEvent[], picked: TraceEvent[]): string {
  return renderToStaticMarkup(
    createElement(AnalysisPanel, {
      job,
      focused,
      picked,
      comparison: undefined,
      onOpen: () => undefined,
      onPick: () => undefined,
      onFile: () => undefined,
      onTrace: () => undefined,
      onClear: () => undefined,
      tower: undefined,
      onNode: () => undefined,
    }),
  );
}

const coder = event('a', 0, 10 * MIN, { run: run('coder') });
const checks = Array.from({ length: 9 }, (_, i) =>
  event(`c${i}`, (10 + i) * MIN, (10 + i) * MIN + 1000, { who: 'script', kind: 'check', title: `project check ${i}` }),
);

describe('AnalysisPanel with picked events', () => {
  it('keeps the verdict head drawn when the picked events are script checks', () => {
    const html = render(jobWith([coder, ...checks]), [coder, ...checks], checks);
    expect(html).toContain('aria-label="Answers"');
    expect(html).toContain('The last check passed.');
  });

  it('names the first five picked events and says how many more there are', () => {
    const html = render(jobWith([coder, ...checks]), [coder, ...checks], checks);
    expect(html).toContain('9 events selected');
    expect(html.match(/<button>\d{2}:\d{2} project check/g)).toHaveLength(5);
    expect(html).toContain('and 4 more');
  });

  it('draws no selection line when nothing is picked', () => {
    const html = render(jobWith([coder]), [coder], []);
    expect(html).not.toContain('selected');
    expect(html).not.toContain('See in Trace');
  });

  it('draws no Cost button when the range has no model run', () => {
    const html = render(jobWith(checks), checks, []);
    expect(html).toContain('No model runs in this range. Widen it in the time bar.');
    expect(html.match(/<nav class="jump">.*?<\/nav>/)?.[0]).not.toContain('>Cost<');
  });
});
