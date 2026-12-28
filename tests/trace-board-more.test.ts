import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TraceStep } from '../src/core/trace';
import { MoreCharts } from '../src/app/trace/board/MoreCharts';

const MIN = 60e3;
const noPick = () => undefined;

function run(title: string, steps: TraceStep[] = []): TraceEvent {
  return {
    id: title,
    phase: 0,
    who: 'model',
    kind: 'run',
    title,
    start: 0,
    end: MIN,
    failed: false,
    run: { agent: 'coder', cost: undefined, calls: 0, rebuilt: false, inputs: [], steps, files: [], findings: [] },
  };
}

function tool(name: string, tone: TraceStep['tone'], target?: string, failed = false): TraceStep {
  return { kind: 'tool', name, target, failed, start: 0, end: 1, tone, cut: false };
}

function moreHtml(events: TraceEvent[]): string {
  return renderToStaticMarkup(h(MoreCharts, { events, onPick: noPick }));
}

describe('MoreCharts', () => {
  it('draws the run time card only when a run has recorded times', () => {
    expect(moreHtml([run('a', [tool('read', 'read', 'src/a.ts')])])).toContain('Where did the time of the runs go?');
    expect(moreHtml([])).not.toContain('Where did the time of the runs go?');
  });

  it('shows a file read by two runs as 2 runs', () => {
    const html = moreHtml([run('a', [tool('read', 'read', 'src/lib/util.ts')]), run('b', [tool('read', 'read', 'src/lib/util.ts')])]);
    expect(html).toContain('What was read again and again?');
    expect(html).toContain('2 runs');
  });

  it('draws no reads card when no file is read by more than one run', () => {
    expect(moreHtml([run('a', [tool('read', 'read', 'src/a.ts')])])).not.toContain('What was read again and again?');
  });

  it('always draws the went well and went wrong card with its two headings', () => {
    const html = moreHtml([]);
    expect(html).toContain('What went well, and what went wrong?');
    expect(html).toContain('Went well');
    expect(html).toContain('Went wrong');
    expect(html).toContain('Nothing by these rules.');
  });

  it('gives the checks line the counts of the runs that started a check', () => {
    const passed = run('a', [tool('check', 'check')]);
    const html = moreHtml([passed]);
    expect(html).toContain('Checks the runs started: 1 passed at once, 0 after a fix, 0 still fail.');
  });

  it('draws no checks line when no run started a check', () => {
    expect(moreHtml([run('a', [tool('read', 'read', 'src/a.ts')])])).not.toContain('Checks the runs started');
  });
});
