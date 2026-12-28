import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnalysisAnswers } from '../src/app/trace/AnalysisAnswers';
import { hasNode, NodeTable, type TowerShape } from '../src/app/trace/NodeTable';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';

const MIN = 60e3;

function run(agent: string, node?: string): TraceRun {
  return { agent, node, calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [] };
}

function runEvent(id: string, start: number, end: number): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start, end, failed: false, run: run('coder', 'build.coder') };
}

const merge: TraceEvent = { id: 'm1', phase: 0, who: 'script', kind: 'merge', title: 'PR 7', start: 2 * MIN, end: 3 * MIN, failed: false };

// A small job with one run and a merge, and no reviews.
const job: TraceJob = {
  id: 'job-1',
  source: 'squad',
  phases: [{ name: 'Build', kind: 'work', events: [runEvent('r1', 0, MIN), merge] }],
};

const events = job.phases.flatMap((p) => p.events);
const tower: TowerShape = { layers: [{ id: 'build', nodes: [{ id: 'coder' }] }] };

function render(comparison: Parameters<typeof AnalysisAnswers>[0]['comparison'], partial = false): string {
  return renderToStaticMarkup(
    createElement(AnalysisAnswers, {
      job,
      events,
      partial,
      comparison,
      onPick: () => {},
    }),
  );
}

describe('the answers page', () => {
  it('answers Yes from the merge, and says nothing needs a change when no proposal is raised', () => {
    const html = render(undefined);
    expect(html).toContain('Merged: PR 7.');
    expect(html).toContain('Nothing here needs a change, by these rules.');
  });

  it('marks Yes with a check in the check colour, and the answer word in the same colour', () => {
    const html = render(undefined);
    expect(html).toContain('<span aria-hidden="true" style="color:var(--live-done)">✓</span> Yes');
    expect(html).toContain('<p class="answer" style="color:var(--live-done)">');
  });

  it('no longer draws the node table on the answers page: it lives under All the data', () => {
    expect(render(undefined)).not.toContain('How did each part of the tower do?');
  });

  it('says the answer speaks of the whole job when the range is only a part', () => {
    expect(render(undefined, true)).toContain('This speaks of the whole job, not only the range in view.');
    expect(render(undefined, false)).not.toContain('This speaks of the whole job');
  });

  it('says fewer than 3 earlier jobs cannot be compared', () => {
    const html = render({ earlier: 2, rows: [] });
    expect(html).toContain('Only 2 earlier jobs of this tower are recorded: at least 3 are needed to compare.');
  });

  it('shows the comparison rows when 3 or more earlier jobs are recorded', () => {
    const html = render({
      earlier: 3,
      rows: [{ name: 'Cost', now: '$1.00', usual: '$1.00', ratio: 1, word: 'as usual' }],
    });
    expect(html).toContain('<td>Cost</td><td>$1.00</td><td>$1.00</td><td>as usual</td>');
    expect(html).toContain('Usual is the middle value of the 3 earlier jobs of this tower.');
    expect(html).not.toContain('Only 3');
  });

  it('marks a figure that is not as usual in amber', () => {
    const html = render({
      earlier: 3,
      rows: [{ name: 'Cost', now: '$4.00', usual: '$2.00', ratio: 2, word: 'more than usual' }],
    });
    expect(html).toContain('<td style="color:var(--amber)">more than usual</td>');
  });

  it('says a job opened from a file has no earlier jobs to compare with', () => {
    expect(render(undefined)).toContain('This job was opened from a file, so there are no earlier jobs to compare it with.');
  });
});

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
