import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TracePhase, TraceStep } from '../src/core/trace';
import { RunsChart } from '../src/app/trace/board/RunsChart';
import { ToolsChart } from '../src/app/trace/board/ToolsChart';

const MIN = 60e3;
const hues = new Map([['coder', '#4af']]);
const noPick = () => undefined;

function run(title: string, cost: number | undefined, steps: TraceStep[] = []): TraceEvent {
  return {
    id: title,
    phase: 0,
    who: 'model',
    kind: 'run',
    title,
    start: 0,
    end: MIN,
    failed: false,
    run: { agent: 'coder', cost, calls: 0, rebuilt: false, inputs: [], steps, files: [], findings: [] },
  };
}

function tool(name: string, failed: boolean, target?: string): TraceStep {
  return { kind: 'tool', name, target, failed, start: 0, end: 1, tone: 'read', cut: false };
}

function phase(name: string, events: TraceEvent[]): TracePhase {
  return { name, kind: 'work', events };
}

function runsHtml(events: TraceEvent[]): string {
  return renderToStaticMarkup(h(RunsChart, { events, phases: [phase('build', events)], hues, onPick: noPick }));
}

function toolsHtml(events: TraceEvent[]): string {
  return renderToStaticMarkup(h(ToolsChart, { events, onPick: noPick }));
}

describe('runs chart', () => {
  it('draws the nine dearest runs, the dearest first, and leaves out the rest', () => {
    const events = Array.from({ length: 10 }, (_, i) => run(`run ${i}`, i + 1));
    const html = runsHtml(events);
    expect(html).toContain('Which runs cost the most?');
    expect(html).toContain('The 9 dearest of 10 runs, with the time each one took.');
    expect(html).not.toContain('run 0<');
    expect(html.indexOf('run 9')).toBeLessThan(html.indexOf('run 1<'));
  });

  it('says every run is drawn when there are nine or fewer', () => {
    expect(runsHtml([run('a', 1), run('b', 2)])).toContain('Every run, with the time it took.');
  });

  it('leaves out a run with no known cost', () => {
    const html = runsHtml([run('priced', 0.5), run('unpriced', undefined)]);
    expect(html).toContain('priced');
    expect(html).not.toContain('unpriced');
  });

  it('draws nothing when no run has a known cost', () => {
    expect(runsHtml([run('unpriced', undefined)])).toBe('');
  });

  it('keys the faded part as spent on cut answers when a run has one', () => {
    const cut: TraceStep = { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false, cost: 0.01, limited: true };
    expect(runsHtml([run('cut', 0.05, [cut])])).toContain('faded: spent on cut answers');
  });

  it('leaves the cut answers out of the key when no run has one', () => {
    expect(runsHtml([run('a', 0.05)])).not.toContain('spent on cut answers');
  });
});

describe('tools chart', () => {
  it('says how many calls failed and the targets that failed at least twice, the most first', () => {
    const events = [
      run('a', 0.1, [tool('typecheck', true, 'typecheck'), tool('typecheck', true, 'typecheck'), tool('read_file', false, 'src/x.ts')]),
      run('b', 0.1, [tool('typecheck', true, 'typecheck'), tool('tests', true, 'tests/a.test.ts')]),
    ];
    expect(toolsHtml(events)).toContain('4 of 5 calls failed. Failed most: typecheck 3 times.');
  });

  it('says no call failed when none did', () => {
    const html = toolsHtml([run('a', 0.1, [tool('read_file', false, 'src/x.ts')])]);
    expect(html).toContain('No call failed.');
    expect(html).toContain('read file');
  });

  it('draws nothing with no tool call', () => {
    expect(toolsHtml([run('a', 0.1)])).toBe('');
  });
});
