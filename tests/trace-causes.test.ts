import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TraceRun } from '../src/core/trace';
import { well, wrong } from '../src/app/trace/causes';

function ev(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'script', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function finding(over: Partial<TraceFinding> = {}): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', ...over };
}

function check(id: string, start: number, failed = false): TraceEvent {
  return ev(id, start, start + 1, { kind: 'check', failed });
}

describe('wrong', () => {
  it('names the runs of an agent that did not finish, with their outcome and cost', () => {
    const events = [
      ev('a', 1, 2, { run: run({ agent: 'coder', outcome: 'step-cap', cost: 0.5 }), failed: true }),
      ev('b', 3, 4, { run: run({ agent: 'coder', outcome: 'step-cap', cost: 0.25 }), failed: true }),
      ev('c', 5, 6, { run: run({ agent: 'coder', cost: 1 }) }),
    ];
    expect(wrong(events)).toEqual([
      { text: 'coder: 2 of 3 runs did not finish (stopped at the step limit), $0.750.', events: [events[0], events[1]], cost: 0.75 },
    ]);
  });

  it('counts one line per agent, with each outcome counted when an agent has more than one', () => {
    const costed = (outcome: string, cost: number) => ev('x', 1, 2, { run: run({ agent: 'reviewer', outcome, cost }), failed: true });
    const events = [
      costed('crash', 0.02),
      costed('crash', 0.005),
      costed('empty-answer', 0.01),
      costed('empty-answer', 0.004),
      ev('ok', 9, 10, { run: run({ agent: 'reviewer', cost: 0.1 }) }),
      ev('other', 11, 12, { run: run({ agent: 'coder', outcome: 'crash' }), failed: true }),
    ];
    expect(wrong(events).map((p) => p.text)).toEqual([
      'reviewer: 4 of 5 runs did not finish (2 crashed, 2 gave an empty answer), $0.039.',
      'coder: 1 of 1 run did not finish (crashed).',
    ]);
  });

  it('ends the line after the parenthesis when no cost is recorded', () => {
    const events = [
      ev('a', 1, 2, { run: run({ agent: 'reviewer', outcome: 'empty-answer' }), failed: true }),
      ev('b', 3, 4, { run: run({ agent: 'reviewer' }) }),
    ];
    expect(wrong(events).map((p) => p.text)).toEqual(['reviewer: 1 of 2 runs did not finish (gave an empty answer).']);
  });

  it('says a failed check passed later when a later check is ok', () => {
    const events = [check('c1', 1, true), check('c2', 3)];
    expect(wrong(events)).toEqual([{ text: '1 of 2 checks failed, passed later.', events: [events[0]] }]);
  });

  it('says a failed check did not pass later when the last one failed', () => {
    const events = [check('c1', 1), check('c2', 3, true)];
    expect(wrong(events)[0].text).toBe('1 of 2 checks failed.');
  });

  it('counts failed script steps by kind and leaves out the gate', () => {
    const events = [
      ev('x', 1, 2, { kind: 'install', failed: true }),
      ev('y', 3, 4, { kind: 'install', failed: true }),
      ev('g', 5, 6, { kind: 'gate', failed: true }),
    ];
    expect(wrong(events).map((p) => p.text)).toEqual(['install: 2 script steps failed.']);
  });

  it('names a run whose own last check failed', () => {
    const events = [ev('r', 1, 2, { run: run({ steps: [{ kind: 'tool', name: 'test', tone: 'check', failed: true, start: 1, end: 2, cut: false }] }) })];
    expect(wrong(events).map((p) => p.text)).toContain('1 run ended with the last check failing.');
  });

  it('counts a serious objection that was fixed, postponed or has no outcome', () => {
    const events = [
      ev('r', 1, 2, {
        run: run({
          findings: [
            finding({ severity: 'high', outcome: 'fixed' }),
            finding({ severity: 'high', outcome: 'postponed' }),
            finding({ severity: 'high' }),
          ],
        }),
      }),
    ];
    expect(wrong(events).map((p) => p.text)).toEqual(['3 serious objections were right or are still open.']);
  });

  it('says one serious objection in the singular', () => {
    const events = [ev('r', 1, 2, { run: run({ findings: [finding({ severity: 'high', outcome: 'postponed' })] }) })];
    expect(wrong(events).map((p) => p.text)).toEqual(['1 serious objection was right or is still open.']);
  });

  it('does not count a dropped serious objection', () => {
    const events = [ev('r', 1, 2, { run: run({ findings: [finding({ severity: 'high', outcome: 'dropped' })] }) })];
    expect(wrong(events)).toEqual([]);
  });

  it('names an agent whose objections were mostly dropped, once it has three with an outcome', () => {
    const events = [
      ev('r', 1, 2, { run: run({ agent: 'reviewer', findings: [finding({ outcome: 'dropped' }), finding({ outcome: 'dropped' }), finding({ outcome: 'fixed' })] }) }),
      ev('s', 3, 4, { run: run({ agent: 'security', findings: [finding({ outcome: 'fixed' })] }) }),
    ];
    expect(wrong(events).map((p) => p.text)).toEqual(['reviewer: 2 of its 3 objections were dropped as wrong.']);
  });

  it('stays silent about dropped objections when an agent has fewer than three with an outcome', () => {
    const events = [
      ev('r', 1, 2, { run: run({ agent: 'reviewer', findings: [finding({ outcome: 'dropped' }), finding({ outcome: 'dropped' })] }) }),
      ev('s', 3, 4, { run: run({ agent: 'security', findings: [finding({ outcome: 'fixed' }), finding({ outcome: 'fixed' }), finding({ outcome: 'fixed' })] }) }),
    ];
    expect(wrong(events)).toEqual([]);
  });

  it('orders the points by cost, then by the number of events', () => {
    const cheap = [ev('a', 1, 2, { kind: 'install', failed: true }), ev('b', 3, 4, { kind: 'install', failed: true })];
    const dear = ev('c', 5, 6, { run: run({ agent: 'coder', outcome: 'crash', cost: 2 }), failed: true });
    const texts = wrong([...cheap, dear]).map((p) => p.text);
    expect(texts).toEqual(['coder: 1 of 1 run did not finish (crashed), $2.000.', 'install: 2 script steps failed.']);
  });

  it('returns nothing for a job with no reviews and nothing failed', () => {
    expect(wrong([ev('a', 1, 2, { kind: 'check' })])).toEqual([]);
  });
});

describe('well', () => {
  it('says every check passed when none failed', () => {
    const events = [check('c1', 1), check('c2', 3)];
    expect(well(events).map((p) => p.text)).toContain('2 checks passed, none failed.');
  });

  it('says every run finished when at least two ran and none failed', () => {
    const events = [ev('a', 1, 2, { run: run() }), ev('b', 3, 4, { run: run() })];
    expect(well(events).map((p) => p.text)).toContain('2 runs finished.');
  });

  it('says every reviewer approved when each last word is approve', () => {
    const events = [
      ev('a', 1, 2, { run: run({ agent: 'r1', verdict: 'changes' }) }),
      ev('b', 3, 4, { run: run({ agent: 'r1', verdict: 'approve' }) }),
      ev('c', 5, 6, { run: run({ agent: 'r2', verdict: 'approve' }) }),
    ];
    expect(well(events).map((p) => p.text)).toContain('Every reviewer approved in the end.');
  });

  it('does not say reviewers approved when one ended asking for changes', () => {
    const events = [
      ev('a', 1, 2, { run: run({ agent: 'r1', verdict: 'approve' }) }),
      ev('b', 3, 4, { run: run({ agent: 'r2', verdict: 'changes' }) }),
    ];
    expect(well(events).map((p) => p.text)).not.toContain('Every reviewer approved in the end.');
  });

  it('counts the objections that led to a fix', () => {
    const events = [ev('a', 1, 2, { run: run({ verdict: 'changes', findings: [finding({ outcome: 'fixed' }), finding({ outcome: 'fixed' })] }) })];
    expect(well(events).map((p) => p.text)).toContain('2 objections led to a fix.');
  });

  it('says no serious objection was right when reviews and outcomes exist and none was fixed', () => {
    const events = [ev('a', 1, 2, { run: run({ verdict: 'approve', findings: [finding({ severity: 'high', outcome: 'dropped' })] }) })];
    expect(well(events).map((p) => p.text)).toContain('No serious objection was right.');
  });

  it('drops the no-serious-objection sentence when a serious objection is postponed', () => {
    const events = [
      ev('a', 1, 2, { run: run({ verdict: 'approve', findings: [finding({ severity: 'high', outcome: 'dropped' }), finding({ severity: 'high', outcome: 'postponed' })] }) }),
    ];
    expect(well(events).map((p) => p.text)).not.toContain('No serious objection was right.');
  });

  it('says no serious objection was right when none is serious and one was decided', () => {
    const events = [ev('a', 1, 2, { run: run({ verdict: 'approve', findings: [finding({ outcome: 'dropped' })] }) })];
    expect(well(events).map((p) => p.text)).toContain('No serious objection was right.');
  });

  it('says nothing about reviews in a job with no reviews', () => {
    const events = [ev('a', 1, 2, { run: run({ findings: [finding({ severity: 'high', outcome: 'fixed' })] }) })];
    const texts = well(events).map((p) => p.text);
    expect(texts).not.toContain('No serious objection was right.');
    expect(texts).not.toContain('Every reviewer approved in the end.');
  });
});
