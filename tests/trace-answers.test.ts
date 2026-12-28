import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hasNode, NodeTable, type TowerShape } from '../src/app/trace/NodeTable';
import type { TraceEvent, TraceRun } from '../src/core/trace';

const MIN = 60e3;

function run(agent: string, node?: string): TraceRun {
  return { agent, node, calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [] };
}

function runEvent(id: string, start: number, end: number): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start, end, failed: false, run: run('coder', 'build.coder') };
}

const tower: TowerShape = { layers: [{ id: 'build', nodes: [{ id: 'coder' }] }] };

describe('hasNode', () => {
  it('finds a node of the tower on screen by its layer and node name', () => {
    expect(hasNode(tower, 'build.coder')).toBe(true);
  });

  it('refuses a node the tower does not have, and any node when no tower is on screen', () => {
    expect(hasNode(tower, 'build.reviewer')).toBe(false);
    expect(hasNode(undefined, 'build.coder')).toBe(false);
  });
});

function renderTable(events: TraceEvent[]): string {
  return renderToStaticMarkup(createElement(NodeTable, { events, tower, onNode: () => {} }));
}

describe('the parts of the tower table', () => {
  it('makes a node on screen a button and a node the tower lacks plain text', () => {
    const html = renderTable([runEvent('r1', 0, MIN), { ...runEvent('r2', 0, MIN), run: run('reviewer', 'build.reviewer') }]);
    expect(html).toContain('<td><button>build.coder</button></td>');
    expect(html).toContain('<td>build.reviewer</td>');
  });

  it('shows the Objections and Right columns only when a run raised an objection', () => {
    expect(renderTable([runEvent('r1', 0, MIN)])).not.toContain('>Objections</th>');
    const raised: TraceEvent = {
      ...runEvent('r1', 0, MIN),
      run: { ...run('coder', 'build.coder'), findings: [{ id: 'f1', severity: 'high', what: 'bug', outcome: 'fixed' }] },
    };
    const html = renderTable([raised]);
    expect(html).toContain('>Objections</th>');
    expect(html).toContain('>Right</th>');
  });

  it('is labelled as the parts of the tower, and is the root of the table block', () => {
    const html = renderTable([runEvent('r1', 0, MIN)]);
    expect(html.startsWith('<div class="table-scroll"><table aria-label="Parts of the tower">')).toBe(true);
  });
});
