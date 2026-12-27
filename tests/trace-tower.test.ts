import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { colourAt, passedCount, towerModel, type TowerView } from '../src/app/trace/towerModel';

function step(tone: TraceStep['tone']): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone, cut: false };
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

const plain: TowerView = { picked: new Set(), query: '' };

const twin = event('t', 'person', 0, 10, { title: 'twin' });
const twinScript = event('s', 'script', 0, 5, { title: 'script' });
const late = event('l', 'person', 100, 110, { title: 'late' });
const simultaneous: TraceJob = {
  id: 'k',
  source: 'squad',
  phases: [{ name: 'plan', kind: 'plan', events: [twin, twinScript, late] }],
};

const first = event('p1', 'person', 0, 5, { title: 'first' });
const second = event('p2', 'person', 6, 8, { title: 'second' });
const third = event('p3', 'person', 9, 12, { title: 'third' });
const records: TraceJob = {
  id: 'r',
  source: 'squad',
  phases: [{ name: 'plan', kind: 'plan', events: [first, second, third] }],
};

describe('tower model: playhead count', () => {
  it('counts every event when the playhead is at the end', () => {
    expect(passedCount(job, 1)).toBe(4);
  });

  it('counts both events that start at the same time when the playhead is on them', () => {
    expect(passedCount(simultaneous, 0)).toBe(2);
  });

  it('counts the events started before a playhead that lies between two starts', () => {
    expect(passedCount(simultaneous, 0.5)).toBe(2);
    expect(passedCount(simultaneous, 0.95)).toBe(3);
  });

  it('gives the same count for two playheads between the same two events', () => {
    expect(passedCount(job, 0.5)).toBe(2);
    expect(passedCount(job, 0.6)).toBe(2);
  });

  it('counts the events that start at or before the playhead, in start order', () => {
    expect(passedCount(job, 0.1)).toBe(1);
    expect(passedCount(job, 0.8)).toBe(3);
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
    const model = towerModel(job, plain);
    const passed = passedCount(job, 0.4);
    expect(colourAt(model.markers.script[0], passed)).toBe('var(--plate)');
    expect(model.cells.every((c) => colourAt(c, passed) === 'var(--plate)')).toBe(true);
    const alpha = model.markers.person.find((m) => m.events.includes('a'));
    expect(alpha && colourAt(alpha, passed)).toBe('var(--white)');
  });

  it('dims the events outside the pick, and keeps the picked ones', () => {
    const model = towerModel(job, { ...plain, picked: new Set(['a']) });
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--white)');
    expect(model.markers.person.find((m) => m.events.includes('c'))?.colour).toBe('var(--plate)');
    expect(model.markers.script[0].colour).toBe('var(--plate)');
  });

  it('keeps an event out of the pick dimmed however far the playhead has gone', () => {
    const model = towerModel(job, { ...plain, picked: new Set(['a']) });
    const gamma = model.markers.person.find((m) => m.events.includes('c'));
    expect(gamma && colourAt(gamma, 4)).toBe('var(--plate)');
    expect(gamma?.litFrom).toBe(Infinity);
  });

  it('lights a node from its first event in the pick and the search, not from its first event', () => {
    const model = towerModel(records, { ...plain, picked: new Set(['p2', 'p3']) });
    const node = model.markers.person[0];
    expect(node.litFrom).toBe(1);
    expect(colourAt(node, 1)).toBe('var(--plate)');
    expect(colourAt(node, 2)).toBe('var(--white)');
  });

  it('lights only the clipped event at the end of the job, and every event with no clip', () => {
    const threeJob: TraceJob = { id: 'c', source: 'squad', phases: [{ name: 'plan', kind: 'plan', events: [alpha, beta, gamma] }] };
    const passed = passedCount(threeJob, 1);
    const litOf = (view: TowerView, id: string) => {
      const model = towerModel(threeJob, view);
      const marker = [...model.markers.person, ...model.markers.script].find((m) => m.events.includes(id));
      return marker && colourAt(marker, passed);
    };
    expect(litOf({ ...plain, clip: ['a'] }, 'a')).toBe('var(--white)');
    expect(litOf({ ...plain, clip: ['a'] }, 'b')).toBe('var(--plate)');
    expect(litOf({ ...plain, clip: ['a'] }, 'c')).toBe('var(--plate)');
    expect(litOf(plain, 'a')).toBe('var(--white)');
    expect(litOf(plain, 'b')).toBe('var(--dim)');
    expect(litOf(plain, 'c')).toBe('var(--live-error)');
  });

  it('dims the events whose names do not match the search', () => {
    const model = towerModel(job, { ...plain, query: 'alp' });
    expect(model.markers.person.find((m) => m.events.includes('a'))?.colour).toBe('var(--white)');
    expect(model.markers.person.find((m) => m.events.includes('d'))?.colour).toBe('var(--plate)');
  });
});
