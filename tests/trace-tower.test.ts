import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { passedCount, towerModel, type TowerView } from '../src/app/trace/towerModel';

function step(tone: TraceStep['tone']): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone, untimed: false, cut: false };
}

function run(steps: TraceStep[]): TraceRun {
  return { agent: 'coder', calls: 1, rebuilt: false, inputs: [], steps, files: [], findings: [] };
}

function event(id: string, who: TraceEvent['who'], start: number, end: number, extra: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who, kind: 'k', title: `title ${id}`, start, end, failed: false, ...extra };
}

const alpha = event('a', 'person', 0, 10, { title: 'alpha' });
const beta = event('b', 'script', 50, 60, { title: 'beta', run: run([step('edit'), step('read'), step('check')]) });
const gamma = event('c', 'person', 90, 100, { title: 'gamma', failed: true });
const delta = event('d', 'person', 110, 120, { title: 'delta', phase: 1 });

const job: TraceJob = {
  id: 'j',
  source: 'squad',
  phases: [
    { name: 'plan', kind: 'plan', events: [alpha, beta, gamma] },
    { name: 'work', kind: 'work', events: [delta] },
  ],
};

const plain: TowerView = { metric: 'actions', compress: false, passed: 4, picked: new Set(), query: '' };

describe('tower model: playhead count', () => {
  it('counts every event when the playhead is at the end', () => {
    expect(passedCount(job, false, 1)).toBe(4);
  });

  it('gives the same count for two playheads between the same two events', () => {
    expect(passedCount(job, false, 0.5)).toBe(2);
    expect(passedCount(job, false, 0.6)).toBe(2);
  });

  it('counts the events that start at or before the playhead, in start order', () => {
    expect(passedCount(job, false, 0.1)).toBe(1);
    expect(passedCount(job, false, 0.8)).toBe(3);
  });
});

describe('tower model: floors', () => {
  it('stacks the first phase at the top, one floor per phase', () => {
    const model = towerModel(job, plain);
    expect(model.floors.map((f) => f.title)).toEqual(['plan', 'work']);
    expect(model.floors[0].y).toBeGreaterThan(model.floors[1].y);
  });

  it('places one marker per node: the person and script records each stand alone', () => {
    const model = towerModel(job, plain);
    const ids = [...model.markers.person, ...model.markers.script, ...model.markers.model].flatMap((m) => m.events);
    expect(ids.sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(model.markers.script.map((m) => m.events)).toEqual([['b']]);
  });

  it('makes one cell per tool step of a run', () => {
    const model = towerModel(job, plain);
    expect(model.cells).toHaveLength(3);
    expect(model.cells.every((c) => c.events.join() === 'b')).toBe(true);
  });
});

describe('tower model: open phase', () => {
  it('leaves out the floors above the open phase and keeps its index', () => {
    const model = towerModel(job, { ...plain, phase: 1 });
    expect(model.floors.map((f) => [f.index, f.title])).toEqual([[1, 'work']]);
  });

  it('keeps the floors below the open phase, dimmed', () => {
    const model = towerModel(job, { ...plain, phase: 0 });
    expect(model.floors.map((f) => f.index)).toEqual([0, 1]);
    expect(model.markers.script[0].colour).toBe('var(--dim)');
    expect(model.markers.person.find((m) => m.events.includes('d'))?.colour).toBe('var(--plate)');
  });

  it('names the agent of each model run on the open phase, in front of its marker', () => {
    const model = towerModel(job, { ...plain, phase: 0 });
    const marker = model.markers.script[0];
    expect(model.names).toEqual([{ text: 'coder', x: marker.x, y: marker.y + 0.3, z: marker.z + 0.7 }]);
  });

  it('names nothing when no phase is open, or the open phase has no model run', () => {
    expect(towerModel(job, plain).names).toEqual([]);
    expect(towerModel(job, { ...plain, phase: 1 }).names).toEqual([]);
  });
});

describe('tower model: colours', () => {
  it('colours a failed event red and a step by its tone', () => {
    const model = towerModel(job, plain);
    expect(model.markers.person.find((m) => m.events.includes('c'))?.colour).toBe('var(--live-error)');
    expect(model.cells.map((c) => c.colour)).toEqual(['var(--amber)', 'var(--live-run)', 'var(--live-done)']);
  });

  it('colours the open event cyan', () => {
    const model = towerModel(job, { ...plain, event: 'a' });
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--live-run)');
  });

  it('keeps the step colours of the open event, so its cells still show what it did', () => {
    const model = towerModel(job, { ...plain, event: 'b' });
    expect(model.cells.map((c) => c.colour)).toEqual(['var(--amber)', 'var(--live-run)', 'var(--live-done)']);
  });

  it('dims an event that starts after the playhead, and keeps one before it', () => {
    const model = towerModel(job, { ...plain, passed: passedCount(job, false, 0.4) });
    expect(model.markers.script[0].colour).toBe('var(--plate)');
    expect(model.cells.every((c) => c.colour === 'var(--plate)')).toBe(true);
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--white)');
  });

  it('dims the events outside the pick, and keeps the picked ones', () => {
    const model = towerModel(job, { ...plain, picked: new Set(['a']) });
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--white)');
    expect(model.markers.person.find((m) => m.events.includes('c'))?.colour).toBe('var(--plate)');
    expect(model.markers.script[0].colour).toBe('var(--plate)');
  });

  it('dims the events whose names do not match the search', () => {
    const model = towerModel(job, { ...plain, query: 'alp' });
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--white)');
    expect(model.markers.person.find((m) => m.events.includes('d'))?.colour).toBe('var(--plate)');
  });
});
