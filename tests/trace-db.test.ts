import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { openTraces } from '../src/server/trace-db.ts';
// The runner's helper is plain .mjs with no types; the test imports it directly.
import { openStore } from '../tools/squad/trace-store.mjs';

const T0 = Date.UTC(2025, 0, 1);

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'trace-db-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Writes two jobs of source "squad" through the real store, then closes it so the file is complete. */
async function seed(path: string): Promise<void> {
  const store = await openStore(path, T0);
  store.startRun({ id: 'r1', source: 'squad', tower: 'Sales', project: 'p', job: 7, agent: 'coder', started: T0 });
  store.addEvent({ id: 'e1', source: 'squad', runId: 'r1', project: 'p', job: 7, kind: 'tool', name: 'read', started: T0 + 10, ended: T0 + 20, input: 'the prompt', output: 'the answer' });
  store.endRun('r1', { ended: T0 + 30, outcome: 'finish', cost: 0.25, promptTokens: 3, cachedTokens: 0, outputTokens: 4 });
  store.startRun({ id: 'r2', source: 'squad', tower: 'Ops', project: 'p', job: 7, agent: 'reviewer', started: T0 + 40 });
  store.endRun('r2', { ended: T0 + 50, outcome: 'error', cost: 0.5 });
  store.addEvent({ id: 'e2', source: 'squad', project: 'p', job: 8, kind: 'check', name: 'lint', started: T0 + 100, ended: T0 + 200 });
  store.close();
}

describe('trace reader', () => {
  it('lists each job with its tower, run count, cost and failed runs, latest end first', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const jobs = reader.jobs();
    reader.close();
    expect(jobs).toEqual([
      { source: 'squad', tower: null, project: 'p', job: '8', start: T0 + 100, end: T0 + 200, runs: 0, cost: null, failed: 0 },
      { source: 'squad', tower: 'Sales', project: 'p', job: '7', start: T0, end: T0 + 50, runs: 2, cost: 0.75, failed: 1 },
    ]);
  });

  it('returns one job rows: runs in order, events with texts as hash and length', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const { runs, events } = reader.rows({ source: 'squad', project: 'p', job: '7' });
    reader.close();
    expect(runs.map((r) => [r.id, r.agent, r.outcome, r.cost])).toEqual([['r1', 'coder', 'finish', 0.25], ['r2', 'reviewer', 'error', 0.5]]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 'e1', runId: 'r1', name: 'read', data: null });
    expect(events[0].input).toEqual({ hash: expect.any(String), size: 10 });
    expect(events[0].output).toEqual({ hash: expect.any(String), size: 10 });
    expect(events[0].input).not.toHaveProperty('body');
  });

  it('reads a text by its hash, and nothing for an unknown hash', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const { events } = reader.rows({ source: 'squad', project: 'p', job: '7' });
    const input = events[0].input;
    if (!input) throw new Error('the event has no input');
    expect(reader.text(input.hash)).toBe('the prompt');
    expect(reader.text('no-such-hash')).toBeUndefined();
    reader.close();
  });

  it('shows a job that has only events, with no runs', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const { runs, events } = reader.rows({ source: 'squad', project: 'p', job: '8' });
    reader.close();
    expect(runs).toEqual([]);
    expect(events.map((e) => [e.id, e.kind, e.name])).toEqual([['e2', 'check', 'lint']]);
  });

  it('keeps the reference of an expired text with no size, and reads data that is not JSON as null', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const db = new DatabaseSync(path);
    db.prepare('DELETE FROM texts WHERE body = ?').run('the prompt');
    db.prepare("UPDATE events SET data = 'not json' WHERE id = 'e1'").run();
    db.close();
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const { events } = reader.rows({ source: 'squad', project: 'p', job: '7' });
    reader.close();
    expect(events[0].data).toBeNull();
    expect(events[0].input).toEqual({ hash: expect.any(String) });
    expect(events[0].input).not.toHaveProperty('size');
  });

  it('lists at most 500 jobs without an argument, and every job with Infinity', async () => {
    const path = join(tempDir(), 'many.db');
    const store = await openStore(path, T0);
    store.replaceJobs(Array.from({ length: 501 }, (_, i) => ({
      source: 'squad',
      project: 'p',
      tower: 'Sales',
      job: `j${i}`,
      runs: [],
      events: [{ id: `e${i}`, kind: 'check', started: T0 + i, ended: T0 + i + 1 }],
    })));
    store.close();
    const reader = await openTraces(path);
    if (!reader) throw new Error('node:sqlite is needed for these tests');
    const capped = reader.jobs();
    const all = reader.jobs(Infinity);
    reader.close();
    expect(capped).toHaveLength(500);
    expect(all).toHaveLength(501);
  });

  it('resolves to undefined for a missing file, and creates no file', async () => {
    const path = join(tempDir(), 'absent.db');
    expect(await openTraces(path)).toBeUndefined();
    expect(existsSync(path)).toBe(false);
  });

  it('resolves to undefined for a store with a newer schema version', async () => {
    const path = join(tempDir(), 'newer.db');
    await seed(path);
    const db = new DatabaseSync(path);
    db.exec('PRAGMA user_version = 99');
    db.close();
    expect(await openTraces(path)).toBeUndefined();
  });
});
