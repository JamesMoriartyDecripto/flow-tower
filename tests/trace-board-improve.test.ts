import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TracePhase, TraceRun } from '../src/core/trace';
import { headline } from '../src/app/trace/board/headline';
import { improvements } from '../src/app/trace/board/improve';

const MIN = 60_000;

function run(extra: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', model: 'model-a', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...extra };
}

function event(id: string, startMin: number, endMin: number, extra: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: startMin * MIN, end: endMin * MIN, failed: false, ...extra };
}

function phase(name: string, kind: TracePhase['kind'], events: TraceEvent[]): TracePhase {
  return { name, kind, events };
}

function cutCall(cost: number) {
  return { kind: 'call' as const, name: 'model', failed: false, start: 0, end: 1, tone: 'read' as const, cut: false, limited: true, cost };
}

function freeCall() {
  return { kind: 'call' as const, name: 'model', failed: false, start: 0, end: 1, tone: 'read' as const, cut: false, limited: false, cost: 0.01 };
}

describe('improvements: answers cut at the limit', () => {
  it('proposes a higher limit when two calls were cut, and says what that cost', () => {
    const cutRun = (id: string) => event(id, 0, 1, { run: run({ agent: 'writer', steps: [cutCall(0.0335)], cost: 0.0335 }) });
    const [first] = improvements([phase('Write', 'work', [cutRun('a'), cutRun('b'), event('c', 1, 2, { run: run({ steps: [freeCall()], cost: 0.01 }) })])]);
    expect(first).toMatchObject({
      text: 'Raise the answer limit of writer, or give it less to read.',
      why: '2 answers were cut short: $0.0670, 87% of the cost.',
    });
  });

  it('does not propose it for one cut call that finished', () => {
    const one = event('a', 0, 1, { run: run({ agent: 'writer', steps: [cutCall(0.02)] }) });
    expect(improvements([phase('Write', 'work', [one])]).some((i) => i.text.startsWith('Raise the answer limit'))).toBe(false);
  });

  it('proposes it for one cut call whose run was lost', () => {
    const lost = event('a', 0, 1, { failed: true, run: run({ agent: 'writer', steps: [cutCall(0.02)], cost: 0.02 }) });
    const [first] = improvements([phase('Write', 'work', [lost])]);
    expect(first).toMatchObject({ text: 'Raise the answer limit of writer, or give it less to read.', why: '1 answer was cut short: $0.0200, 100% of the cost. 1 run was lost for good.' });
  });

  it('names the agents with cut calls, joined with and', () => {
    const cutBy = (id: string, agent: string) => event(id, 0, 1, { run: run({ agent, steps: [cutCall(0.01)] }) });
    const [first] = improvements([phase('Work', 'work', [cutBy('a', 'writer'), cutBy('b', 'tester'), cutBy('c', 'tester'), cutBy('d', 'lint')])]);
    expect(first.text).toBe('Raise the answer limit of writer, tester and lint, or give them less to read.');
  });
});

describe('improvements: late review rounds', () => {
  function round(name: string, outcome: 'dropped' | 'fixed' | undefined, cost: number | undefined) {
    const finding = { id: 'f', severity: 'medium' as const, what: 'x', outcome };
    return phase(name, 'review', [event(name, 0, 1, { run: run({ agent: 'reviewer', verdict: 'changes', cost, findings: [finding] }) })]);
  }

  it('asks whether review 2 is needed when its objections were all dropped', () => {
    const [first] = improvements([round('Review 1', 'fixed', 0.01), round('Review 2', 'dropped', 0.056)]);
    expect(first).toMatchObject({ text: 'Check whether review 2 is needed.', why: 'It cost $0.0560 and none of its objections was fixed.' });
  });

  it('names the two later rounds and counts their cost when there are three rounds', () => {
    const later = improvements([round('R1', 'fixed', 0.01), round('R2', 'dropped', 0.02), round('R3', 'dropped', 0.03)]);
    expect(later.find((i) => i.text.startsWith('Check'))).toMatchObject({
      text: 'Check whether reviews 2 and 3 are needed.',
      why: 'They cost $0.0500 and none of their objections was fixed.',
    });
  });

  it('does not propose it when a later objection was fixed', () => {
    const later = improvements([round('R1', 'fixed', 0.01), round('R2', 'fixed', 0.02)]);
    expect(later.some((i) => i.text.startsWith('Check'))).toBe(false);
  });

  it('does not propose it when a later objection has no recorded outcome', () => {
    const later = improvements([round('R1', 'fixed', 0.01), round('R2', undefined, 0.02)]);
    expect(later.some((i) => i.text.startsWith('Check'))).toBe(false);
  });

  it('says none was fixed without a cost when no later round records one', () => {
    const [first] = improvements([round('R1', 'fixed', 0.01), round('R2', 'dropped', undefined)]);
    expect(first.why).toBe('None of its objections was fixed.');
  });

  it('says none of their objections was fixed without a cost when no later round records one', () => {
    const [first] = improvements([round('R1', 'fixed', 0.01), round('R2', 'dropped', undefined), round('R3', 'dropped', undefined)]);
    expect(first.why).toBe('None of their objections was fixed.');
  });

  it('says the cost is at least the recorded part when only some later rounds record one', () => {
    const [first] = improvements([round('R1', 'fixed', 0.01), round('R2', 'dropped', 0.02), round('R3', 'dropped', undefined)]);
    expect(first.why).toBe('They cost at least $0.0200 and none of their objections was fixed.');
  });

  it('says the cost is at least the recorded part when one run of a late round has no cost', () => {
    const priced = event('R2a', 0, 1, { run: run({ verdict: 'changes', cost: 0.02, findings: [{ id: 'f', severity: 'medium', what: 'x', outcome: 'dropped' }] }) });
    const unpriced = event('R2b', 1, 2, { run: run({ verdict: 'changes', cost: undefined, findings: [{ id: 'g', severity: 'medium', what: 'y', outcome: 'dropped' }] }) });
    const [first] = improvements([round('R1', 'fixed', 0.01), phase('R2', 'review', [priced, unpriced])]);
    expect(first.why).toBe('It cost at least $0.0200 and none of its objections was fixed.');
  });

  it('counts a failed run that has a verdict once, as a lost answer', () => {
    const failed = event('R2', 0, 1, { failed: true, run: run({ verdict: 'changes', cost: 0.02, findings: [{ id: 'f', severity: 'medium', what: 'x', outcome: 'dropped' }] }) });
    const [first] = improvements([round('R1', 'fixed', 0.01), phase('R2', 'review', [failed])]);
    expect(first.why).toBe('It cost $0.0200 and none of its objections was fixed. 1 of its 1 answers was lost.');
  });

  it('counts the answers of a late round as the runs that did not fail plus the lost ones', () => {
    const ok = event('R2a', 0, 1, { run: run({ verdict: 'changes', cost: 0.01, findings: [{ id: 'f', severity: 'medium', what: 'x', outcome: 'dropped' }] }) });
    const failed = event('R2b', 1, 2, { failed: true, run: run({ verdict: 'changes', cost: 0.01, findings: [{ id: 'g', severity: 'medium', what: 'y', outcome: 'dropped' }] }) });
    const [first] = improvements([round('R1', 'fixed', 0.01), phase('R2', 'review', [ok, failed])]);
    expect(first.why).toBe('It cost $0.0200 and none of its objections was fixed. 1 of its 2 answers was lost.');
  });
});

describe('improvements: waiting', () => {
  it('proposes starting the next step sooner when the wait is 15% of the time and 2 minutes', () => {
    const [first] = improvements([phase('Work', 'work', [event('a', 0, 10), event('b', 20, 30), event('c', 40, 50)])]);
    expect(first).toMatchObject({ text: 'Start the next step sooner.', why: 'Nothing was running for 20 min of 50 min, 10 min of them at once.' });
  });

  it('proposes restarting sooner when the longest wait comes after a lost run', () => {
    const lost = event('a', 0, 10, { failed: true, run: run() });
    const [first] = improvements([phase('Work', 'work', [lost, event('b', 30, 40)])]);
    expect(first.text).toBe('Restart sooner when a run is lost.');
  });

  it('does not propose it for a wait under 2 minutes', () => {
    expect(improvements([phase('Work', 'work', [event('a', 0, 1), event('b', 1.5, 2)])])).toEqual([]);
  });
});

describe('improvements: waits for a person', () => {
  it('gives no advice for a wait that ends with a run a person asked for', () => {
    const askedRun = event('c', 20, 30, { run: run({ askedBy: 'person' }) });
    expect(improvements([phase('Work', 'work', [event('a', 0, 10), askedRun])])).toEqual([]);
  });

  it('still gives advice for a wait that ends with a decision of a person', () => {
    const decision = event('b', 20, 30, { who: 'person' });
    const [first] = improvements([phase('Work', 'work', [event('a', 0, 10), decision, event('d', 50, 61)])]);
    expect(first.text).toBe('Start the next step sooner.');
  });

  it('counts only the waits that were not for a person, in the total and the longest', () => {
    const asked = event('p', 20, 30, { run: run({ askedBy: 'person' }) });
    const [first] = improvements([phase('Work', 'work', [event('a', 0, 10), asked, event('b', 40, 50), event('c', 60, 70)])]);
    expect(first).toMatchObject({ text: 'Start the next step sooner.', why: 'Nothing was running for 20 min of 1.2 h, 10 min of them at once.' });
  });
});

describe('headline', () => {
  const approved = (): TraceJob => ({
    id: 'h1',
    source: 'squad',
    phases: [phase('Review', 'review', [event('r', 0, 1, { run: run({ verdict: 'approve' }) }), event('k', 1, 2, { kind: 'check' })])],
  });

  it('says Checks passed when only the checks passed, and names that no gate or merge is recorded', () => {
    expect(headline(approved(), undefined)).toEqual({
      word: 'Checks passed',
      tone: 'none',
      line: 'The last check passed and the reviews approved. 1 of 1 checks passed. No gate or merge is recorded.',
      note: "This is what the checks and the reviews say. Nobody's own trial of the result is recorded.",
    });
  });

  it('says Delivered when a merge is recorded and nothing failed after it', () => {
    const job: TraceJob = { id: 'h3', source: 'squad', phases: [phase('Ship', 'work', [event('m', 0, 1, { kind: 'merge', title: 'Merge PR #5' })])] };
    expect(headline(job, undefined)).toMatchObject({ word: 'Delivered', tone: 'good', line: 'Merged: Merge PR #5.' });
  });

  it('says Delivered for a recorded outcome that delivered', () => {
    const job: TraceJob = { id: 'h5', source: 'claude-code', phases: [phase('Work', 'work', [event('o', 0, 1, { kind: 'outcome', title: 'Parser fixed' })])] };
    expect(headline(job, undefined)).toMatchObject({ word: 'Delivered', tone: 'good', line: 'Parser fixed.' });
  });

  it('says where the note of a recorded outcome comes from: the job itself, not a check or a review', () => {
    const job: TraceJob = { id: 'h6', source: 'claude-code', phases: [phase('Work', 'work', [event('o', 0, 1, { kind: 'outcome', title: 'Parser fixed' })])] };
    expect(headline(job, undefined)).toMatchObject({
      word: 'Delivered',
      note: "This is what the job says about itself. Nobody's own trial of the result is recorded.",
    });
  });

  it('says the checks and the reviews are the source of a Checks passed note', () => {
    expect(headline(approved(), undefined)).toMatchObject({
      word: 'Checks passed',
      note: "This is what the checks and the reviews say. Nobody's own trial of the result is recorded.",
    });
  });

  it('says Ready to merge when the gate passed and no merge is recorded', () => {
    const job: TraceJob = { id: 'h4', source: 'squad', phases: [phase('Gate', 'work', [event('g', 0, 1, { kind: 'gate' })])] };
    expect(headline(job, undefined)).toMatchObject({
      word: 'Ready to merge',
      tone: 'good',
      line: 'Every check of the gate passed. No merge is recorded.',
    });
  });

  it('says Not ready yet when a reviewer still asked for changes', () => {
    const job: TraceJob = { ...approved(), phases: [phase('Review', 'review', [event('r', 0, 1, { run: run({ agent: 'reviewer', verdict: 'changes' }) })])] };
    expect(headline(job, undefined)).toMatchObject({ word: 'Not ready yet', tone: 'warn', line: 'reviewer still asked for changes at the end.' });
  });

  it('says It did not work when the last check failed, and gives no note', () => {
    const job: TraceJob = { ...approved(), phases: [phase('Check', 'work', [event('k', 0, 1, { kind: 'check', failed: true })])] };
    const result = headline(job, undefined);
    expect(result).toMatchObject({ word: 'It did not work', tone: 'bad', line: 'The last check of the project failed. 0 of 1 checks passed.' });
    expect(result).not.toHaveProperty('note');
  });

  it('says No end recorded when the records do not say how the job ended', () => {
    expect(headline({ id: 'h2', source: 'squad', phases: [] }, undefined)).toMatchObject({
      word: 'No end recorded',
      tone: 'none',
      line: 'The records do not say how it ended.',
    });
  });

  it('adds the checks passed outside the runs to the line', () => {
    const job: TraceJob = {
      ...approved(),
      phases: [phase('Check', 'work', [event('k1', 0, 1, { kind: 'check' }), event('k2', 1, 2, { kind: 'check' })])],
    };
    expect(headline(job, undefined).line).toBe('The last check passed. 2 of 2 checks passed. No gate or merge is recorded.');
  });

  it('adds the comparison with earlier jobs when cost and time were not as usual', () => {
    const rows = [
      { name: 'Start to end', now: '40 min', usual: '20 min', ratio: 2, word: 'more than usual' as const },
      { name: 'Cost', now: '$0.100', usual: '$0.100', ratio: 1, word: 'as usual' as const },
    ];
    expect(headline(approved(), { earlier: 3, rows }).line).toBe(
      'The last check passed and the reviews approved. 1 of 1 checks passed. It took more than usual. No gate or merge is recorded.',
    );
  });
});

describe('improvements: nothing to improve', () => {
  it('gives nothing for a job with no wait, no cut answer and no late round', () => {
    expect(improvements([phase('Work', 'work', [event('a', 0, 10, { run: run({ cost: 0.5 }) })])])).toEqual([]);
  });
});
