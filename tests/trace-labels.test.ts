import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '../src/core/trace';
import { eventLabel, phaseLabel } from '../src/app/trace/labels';

const run = (over: Partial<TraceEvent> = {}): TraceEvent =>
  ({
    id: 'e1',
    title: 'Plan the cart',
    who: 'developer',
    start: 0,
    end: 45e3,
    failed: false,
    run: { agent: 'architect', findings: [], verdict: undefined },
    ...over,
  }) as unknown as TraceEvent;

describe('eventLabel', () => {
  it('shows the phase, the title, then the running agent with the duration', () => {
    expect(eventLabel(run(), 'Build')).toEqual(['Build', 'Plan the cart', 'architect · 45 s']);
  });

  it('names the person who did a script event, with no run', () => {
    const script = run({ who: 'script', run: undefined });
    expect(eventLabel(script)).toEqual(['Plan the cart', 'script · 45 s']);
  });

  it('shows who did an event that took under a second, with no duration', () => {
    expect(eventLabel(run({ end: 800 }), 'Build')).toEqual(['Build', 'Plan the cart', 'architect']);
  });

  it('adds Failed as the last line when the event failed', () => {
    expect(eventLabel(run({ failed: true }), 'Build')).toEqual(['Build', 'Plan the cart', 'architect · 45 s', 'Failed']);
  });
});

describe('phaseLabel', () => {
  it('gives the name, the span of the clock with its duration, then the runs in one line', () => {
    const events = [run({ start: 0, end: 45e3 }), run({ id: 'e2', start: 45e3, end: 90e3 })];
    const [name, span, summary] = phaseLabel({ name: 'Build', events });
    expect(name).toBe('Build');
    expect(span).toMatch(/ · 2 min$/);
    expect(summary).toMatch(/^2 runs · /);
  });
});
