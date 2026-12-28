import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TraceRun, TraceStep } from '../src/core/trace';
import { nodeRows, proposals } from '../src/app/trace/nodeRows';

function ev(id: string, run: Partial<TraceRun>, failed = false): TraceEvent {
  const full: TraceRun = { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...run };
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: 0, end: 1, failed, run: full };
}

function tool(failed: boolean): TraceStep {
  return { kind: 'tool', name: 'read', failed, start: 0, end: 1, tone: 'read', cut: false };
}

function finding(outcome?: TraceFinding['outcome']): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', outcome };
}

/** Runs of one node: `ok` finished runs, then `bad` runs ending with `outcome`. */
function runsOf(node: string, ok: number, bad: number, outcome: string, over: Partial<TraceRun> = {}): TraceEvent[] {
  const made: TraceEvent[] = [];
  for (let i = 0; i < ok; i++) made.push(ev(`${node}-ok-${i}`, { node, ...over }));
  for (let i = 0; i < bad; i++) made.push(ev(`${node}-bad-${i}`, { node, outcome, ...over }, true));
  return made;
}

describe('nodeRows', () => {
  it('sums the runs of a node: cost, lost cost, tools, objections', () => {
    const events = [
      ev('a', { node: 'security', cost: 0.5, steps: [tool(false), tool(true)], findings: [finding('fixed'), finding('dropped'), finding()] }),
      ev('b', { node: 'security', cost: 0.25, steps: [tool(false)], findings: [finding('postponed')] }, true),
    ];
    const [row] = nodeRows(events);
    expect(row).toMatchObject({
      key: 'node security',
      node: 'security',
      agent: 'coder',
      runs: 2,
      finished: 1,
      cost: { known: 0.75, unknown: 0 },
      lost: { known: 0.25, unknown: 0 },
      tools: 3,
      failedTools: 1,
      raised: 4,
      kept: 2,
      dropped: 1,
      undecided: 1,
    });
  });

  it('names each proposal by its kind, not by its text', () => {
    const events = [...runsOf('writer', 2, 3, 'truncated-answer'), ...runsOf('gate', 2, 3, 'no-verdict')];
    const kinds = proposals(nodeRows(events)).map((p) => p.kind);
    expect(kinds).toEqual(['cut', 'silent']);
  });

  it('lists the models of a node once each', () => {
    const events = [
      ev('a', { node: 'review', model: 'opus' }),
      ev('b', { node: 'review', model: 'haiku' }),
      ev('c', { node: 'review', model: 'opus' }),
    ];
    expect(nodeRows(events)[0].models).toEqual(['opus', 'haiku']);
  });

  it('gives a run with no node its own row per agent', () => {
    const events = [ev('a', { agent: 'writer', cost: 1 }), ev('b', { agent: 'writer', cost: 2 })];
    expect(nodeRows(events)).toMatchObject([{ key: 'agent writer', agent: 'writer', node: undefined, runs: 2 }]);
  });

  it('keeps unknown costs apart from a known zero', () => {
    const events = [ev('a', { node: 'lint', cost: 0 }), ev('b', { node: 'docs' }), ev('c', { node: 'lint' })];
    expect(nodeRows(events).map((r) => [r.key, r.cost])).toEqual([
      ['node lint', { known: 0, unknown: 1 }],
      ['node docs', { known: undefined, unknown: 1 }],
    ]);
  });

  it('keeps the lost cost unknown when a failed run has no cost', () => {
    const events = [ev('a', { node: 'docs' }, true), ev('b', { node: 'docs', cost: 2 })];
    expect(nodeRows(events)[0].lost).toEqual({ known: undefined, unknown: 1 });
  });

  it('shows a lost cost of zero when no run of the node failed', () => {
    expect(nodeRows([ev('a', { node: 'lint', cost: 1 })])[0].lost).toEqual({ known: 0, unknown: 0 });
  });

  it('orders the rows by cost, the most first', () => {
    const events = [ev('a', { node: 'small', cost: 1 }), ev('b', { node: 'big', cost: 3 })];
    expect(nodeRows(events).map((r) => r.node)).toEqual(['big', 'small']);
  });
});

describe('proposals', () => {
  it('proposes nothing for a clean job', () => {
    const events = runsOf('security', 20, 0, '', { steps: [tool(false)], findings: [finding('fixed')] });
    expect(proposals(nodeRows(events))).toEqual([]);
  });

  it('proposes an output limit at 20% of runs cut, and not just under it', () => {
    const at = runsOf('security', 4, 1, 'truncated-answer');
    const under = runsOf('security', 5, 1, 'truncated-answer');
    expect(proposals(nodeRows(at))).toMatchObject([
      { text: 'security did not finish 1 of 5 runs: the answer was cut at its limit.', look: 'its output limit, or give it less to read' },
    ]);
    expect(proposals(nodeRows(under))).toEqual([]);
  });

  it('needs at least 2 runs for the output limit rule', () => {
    expect(proposals(nodeRows(runsOf('solo', 0, 1, 'truncated-answer')))).toEqual([]);
  });

  it('proposes a step limit at one run ended step-cap, and not with none', () => {
    const one = runsOf('build', 9, 1, 'step-cap');
    expect(proposals(nodeRows(one))).toMatchObject([{ look: 'its step limit, or split its task' }]);
    expect(proposals(nodeRows(runsOf('build', 10, 0, 'step-cap')))).toEqual([]);
  });

  it('proposes a prompt or model change at 20% no-verdict or empty-answer runs', () => {
    const at = [...runsOf('review', 4, 1, 'no-verdict')];
    const under = [...runsOf('review', 5, 1, 'empty-answer')];
    expect(proposals(nodeRows(at))).toMatchObject([
      { text: 'review gave no verdict or an empty answer in 1 of 5 runs.', look: 'its prompt or its model' },
    ]);
    expect(proposals(nodeRows(under))).toEqual([]);
  });

  it('proposes a prompt fix when more than 60% of 5 decided objections were dropped, not at 60%', () => {
    const over = [ev('a', { node: 'nit', findings: [finding('dropped'), finding('dropped'), finding('dropped'), finding('dropped'), finding('fixed')] })];
    const at = [ev('a', { node: 'nit', findings: [finding('dropped'), finding('dropped'), finding('dropped'), finding('fixed'), finding('fixed')] })];
    expect(proposals(nodeRows(over))).toMatchObject([{ look: 'its prompt: it raises false alarms' }]);
    expect(proposals(nodeRows(at))).toEqual([]);
  });

  it('needs 5 decided objections for the false alarm rule', () => {
    const few = [ev('a', { node: 'nit', findings: [finding('dropped'), finding('dropped'), finding('dropped'), finding('dropped')] })];
    expect(proposals(nodeRows(few))).toEqual([]);
  });

  it('proposes a tool fix at 25% failed calls out of 20, and not under', () => {
    const at = [ev('a', { node: 'edit', steps: [...Array(15).fill(tool(false)), ...Array(5).fill(tool(true))] })];
    const under = [ev('a', { node: 'edit', steps: [...Array(16).fill(tool(false)), ...Array(4).fill(tool(true))] })];
    expect(proposals(nodeRows(at))).toMatchObject([
      { text: 'edit: 5 of 20 tool calls failed.', look: 'the tools it can use and how its prompt names them' },
    ]);
    expect(proposals(nodeRows(under))).toEqual([]);
  });

  it('names only the runs that dropped an objection in the false alarm proposal', () => {
    const dropping = [finding('dropped'), finding('dropped'), finding('dropped'), finding('dropped'), finding('dropped')];
    const events = [
      ev('a', { node: 'nit', findings: dropping }),
      ev('b', { node: 'nit', findings: [finding('fixed')] }),
    ];
    expect(proposals(nodeRows(events))).toMatchObject([{ events: [events[0]] }]);
  });

  it('names only the runs with a failed tool call in the tool proposal', () => {
    const failing = ev('a', { node: 'edit', steps: [...Array(10).fill(tool(false)), ...Array(10).fill(tool(true))] });
    const clean = ev('b', { node: 'edit', steps: Array(5).fill(tool(false)) });
    expect(proposals(nodeRows([failing, clean]))).toMatchObject([{ events: [failing] }]);
  });

  it('orders proposals by the cost lost, then by share', () => {
    const events = [
      ...runsOf('cheap', 0, 2, 'step-cap', { cost: 0.1 }),
      ...runsOf('dear', 0, 2, 'truncated-answer', { cost: 1 }),
    ];
    expect(proposals(nodeRows(events)).map((p) => p.row.node)).toEqual(['dear', 'cheap']);
  });
});
