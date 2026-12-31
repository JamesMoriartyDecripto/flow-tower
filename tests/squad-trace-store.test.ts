import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
// The runner's helper is plain .mjs with no types; the test imports it directly.
import { openStore } from '../tools/squad/trace-store.mjs';

const K = 'abcdefghijklmnopqrstuvwxyz0123';
const SECRET = `sk-${K}`;
const DAY = 86_400_000;
const T0 = Date.UTC(2025, 0, 1);

type StoredEvent = { id: string; kind: string; data: unknown; input: string | null; output: string | null };

const dirs: string[] = [];
function tempPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'trace-store-'));
  dirs.push(dir);
  return join(dir, 'sub', 'trace.db');
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function seenOf(path: string, body: string): number {
  const db = new DatabaseSync(path);
  try {
    return (db.prepare('SELECT seen FROM texts WHERE body = ?').get(body) as { seen: number }).seen;
  } finally {
    db.close();
  }
}

function countTexts(path: string): number {
  const db = new DatabaseSync(path);
  try {
    return (db.prepare('SELECT COUNT(*) AS n FROM texts').get() as { n: number }).n;
  } finally {
    db.close();
  }
}

describe('trace store', () => {
  it('reads a run and its events back in order, with their texts', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'r1', source: 'squad', project: 'p', job: 7, phase: 's1', agent: 'coder', model: 'm', node: 'n', commit: 'abc', started: T0 });
    store.addEvent({ id: 'late', source: 'squad', runId: 'r1', project: 'p', job: 7, kind: 'tool', name: 'b', started: T0 + 20, ended: T0 + 21, input: 'in-b', output: 'out-b' });
    store.addEvent({ id: 'first', source: 'squad', runId: 'r1', project: 'p', job: 7, kind: 'tool', name: 'a', started: T0 + 10, ended: T0 + 11, data: { n: 1 }, input: 'in-a', output: null });
    store.endRun('r1', { ended: T0 + 30, outcome: 'pass', mode: 'loop', cost: null, promptTokens: 1, cachedTokens: 0, outputTokens: 2 });

    expect(store.run('r1')).toMatchObject({ id: 'r1', job: '7', agent: 'coder', commit_sha: 'abc', outcome: 'pass', cost: null, output_tokens: 2 });
    expect(store.run('missing')).toBeUndefined();
    expect(store.events({ source: 'squad', project: 'p', job: 7 }).map((e: StoredEvent) => [e.id, e.data, e.input, e.output])).toEqual([
      ['first', { n: 1 }, 'in-a', null],
      ['late', null, 'in-b', 'out-b'],
    ]);
    store.close();
  });

  it('stores the same input on two events as one text row', async () => {
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ source: 'squad', project: 'p', job: 1, kind: 'a', started: T0, ended: T0, input: 'same text' });
    store.addEvent({ source: 'squad', project: 'p', job: 1, kind: 'b', started: T0, ended: T0, input: 'same text' });
    store.close();
    expect(countTexts(path)).toBe(1);
  });

  it('writes a redacted key from input, name and data as [redacted] in the file bytes', async () => {
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ source: 'squad', project: 'p', job: 2, kind: 'tool', name: SECRET, started: T0, ended: T0, data: { note: SECRET }, input: `key ${SECRET}` });
    store.addEvent({ source: 'squad', project: 'p', job: 2, kind: 'tool', started: T0 + 1, ended: T0 + 1, output: 'second write' });
    store.close();
    const bytes = [path, `${path}-wal`].filter(existsSync).map((f) => readFileSync(f).toString('latin1')).join('\n');
    expect(bytes).not.toContain(K);
    expect(bytes).toContain('[redacted]');
  });

  it('creates the file with mode 0600, and its -wal and -shm files too', async () => {
    if (process.platform === 'win32') return;
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ source: 'squad', project: 'p', job: 3, kind: 'tool', started: T0, ended: T0, input: 'x' });
    for (const f of [path, `${path}-wal`, `${path}-shm`]) {
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).mode & 0o777, f).toBe(0o600);
    }
    store.close();
  });

  it('finds an event written with job 7 when asked with job "7"', async () => {
    const store = await openStore(tempPath(), T0);
    store.addEvent({ id: 'n7', source: 'squad', project: 'p', job: 7, kind: 'tool', started: T0, ended: T0 });
    expect(store.events({ source: 'squad', project: 'p', job: '7' }).map((e: StoredEvent) => e.id)).toEqual(['n7']);
    store.close();
  });

  it('reads a run phase given as a key back as [redacted]', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'r2', source: 'squad', project: 'p', job: 8, phase: SECRET, started: T0 });
    expect(store.run('r2')).toMatchObject({ phase: '[redacted]' });
    store.close();
  });

  it('lets two processes create the same new file at once, and keeps every event', async () => {
    const script = `
      const { openStore } = await import(process.env.STORE_URL);
      const store = await openStore(process.env.STORE_PATH, ${T0});
      for (let i = 0; i < 10; i++) {
        store.addEvent({ source: 'squad', project: 'p', job: 9, kind: process.env.STORE_TAG, started: ${T0} + i, ended: ${T0} + i });
      }
      store.close();
    `;
    const runChild = (path: string, tag: string) => new Promise<number | null>((done) => {
      const env = { ...process.env, STORE_URL: pathToFileURL(resolve('tools/squad/trace-store.mjs')).href, STORE_PATH: path, STORE_TAG: tag };
      const child = spawn(process.execPath, ['--input-type=module', '-e', script], { env, stdio: 'ignore' });
      child.on('exit', (code) => done(code));
    });
    for (let round = 0; round < 15; round++) {
      const path = tempPath();
      expect(await Promise.all([runChild(path, 'a'), runChild(path, 'b')])).toEqual([0, 0]);
      const store = await openStore(path, T0);
      expect(store.events({ source: 'squad', project: 'p', job: 9 })).toHaveLength(20);
      store.close();
    }
  }, 60_000);

  it('rejects with a locked error in under 3 seconds when another connection holds the file', async () => {
    const path = tempPath();
    const holder = await openStore(path, T0);
    holder.close();
    const lock = new DatabaseSync(path);
    lock.exec('BEGIN EXCLUSIVE');
    try {
      const started = Date.now();
      await expect(openStore(path, T0)).rejects.toThrow(/locked/);
      expect(Date.now() - started).toBeLessThan(3000);
    } finally {
      lock.exec('ROLLBACK');
      lock.close();
    }
  });

  it('keeps a text at 14 days and reads it null at 15 days, while the event stays', async () => {
    const path = tempPath();
    const first = await openStore(path, T0);
    first.addEvent({ id: 'e', source: 'squad', project: 'p', job: 4, kind: 'tool', started: T0, ended: T0, input: 'kept until day 14' });
    first.close();

    const at14 = await openStore(path, T0 + 14 * DAY);
    expect(at14.events({ source: 'squad', project: 'p', job: 4 })[0].input).toBe('kept until day 14');
    at14.close();

    const at15 = await openStore(path, T0 + 15 * DAY);
    expect(at15.events({ source: 'squad', project: 'p', job: 4 })).toMatchObject([{ id: 'e', input: null }]);
    at15.close();
  });

  it('deletes a run and its events at 396 days', async () => {
    const path = tempPath();
    const first = await openStore(path, T0);
    first.startRun({ id: 'old', source: 'squad', project: 'p', job: 5, started: T0 });
    first.addEvent({ source: 'squad', project: 'p', job: 5, kind: 'tool', started: T0, ended: T0 });
    first.close();

    const later = await openStore(path, T0 + 396 * DAY);
    expect(later.run('old')).toBeUndefined();
    expect(later.events({ source: 'squad', project: 'p', job: 5 })).toEqual([]);
    later.close();
  });

  it('lets two stores open on one file both write', async () => {
    const path = tempPath();
    const a = await openStore(path, T0);
    const b = await openStore(path, T0);
    a.addEvent({ source: 'squad', project: 'p', job: 6, kind: 'a', started: T0, ended: T0 });
    b.addEvent({ source: 'squad', project: 'p', job: 6, kind: 'b', started: T0 + 1, ended: T0 + 1 });
    expect(a.events({ source: 'squad', project: 'p', job: 6 }).map((e: StoredEvent) => e.kind)).toEqual(['a', 'b']);
    a.close();
    b.close();
  });

  it('refuses a file whose schema version is newer than this code', async () => {
    const path = tempPath();
    await openStore(path, T0).then((s) => s.close());
    const db = new DatabaseSync(path);
    db.exec('PRAGMA user_version = 99');
    db.close();
    await expect(openStore(path, T0)).rejects.toThrow(/schema version 99/);
  });

  it('rebuilds a run with two child runs, one with a child of its own, as a tree from parent_id', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'lead', source: 'sys-a', project: 'p', job: 1, agent: 'lead', started: T0 });
    store.startRun({ id: 'c1', source: 'sys-a', project: 'p', job: 1, agent: 'research', parentId: 'lead', started: T0 + 1 });
    store.startRun({ id: 'c2', source: 'sys-a', project: 'p', job: 1, agent: 'writer', parentId: 'lead', started: T0 + 2 });
    store.startRun({ id: 'g1', source: 'sys-a', project: 'p', job: 1, agent: 'checker', parentId: 'c1', started: T0 + 3 });

    type Node = { id: string; children: Node[] };
    const rows = store.runs({ source: 'sys-a', project: 'p', job: 1 }) as { id: string; parent_id: string | null }[];
    const nodes = new Map<string, Node>(rows.map((r) => [r.id, { id: r.id, children: [] }]));
    let root: Node | undefined;
    for (const r of rows) {
      if (r.parent_id === null) root = nodes.get(r.id);
      else nodes.get(r.parent_id)?.children.push(nodes.get(r.id)!);
    }
    store.close();
    expect(root).toEqual({
      id: 'lead',
      children: [
        { id: 'c1', children: [{ id: 'g1', children: [] }] },
        { id: 'c2', children: [] },
      ],
    });
  });

  it('reads apart the same project and job written by two sources', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'a1', source: 'sys-a', project: 'p', job: 2, agent: 'coder', started: T0 });
    store.startRun({ id: 'b1', source: 'sys-b', project: 'p', job: 2, agent: 'reviewer', started: T0 });
    store.addEvent({ id: 'ea', source: 'sys-a', project: 'p', job: 2, kind: 'call', started: T0, ended: T0 });
    store.addEvent({ id: 'eb', source: 'sys-b', project: 'p', job: 2, kind: 'call', started: T0, ended: T0 });

    expect(store.runs({ source: 'sys-a', project: 'p', job: 2 }).map((r: { id: string }) => r.id)).toEqual(['a1']);
    expect(store.runs({ source: 'sys-b', project: 'p', job: 2 }).map((r: { id: string }) => r.id)).toEqual(['b1']);
    expect(store.events({ source: 'sys-a', project: 'p', job: 2 }).map((e: StoredEvent) => e.id)).toEqual(['ea']);
    expect(store.events({ source: 'sys-b', project: 'p', job: 2 }).map((e: StoredEvent) => e.id)).toEqual(['eb']);
    store.close();
  });

  it('gives a version 1 file its tower column, naming its dev-squad rows and leaving other sources null', async () => {
    const path = tempPath();
    mkdirSync(dirname(path), { recursive: true });
    const old = new DatabaseSync(path);
    old.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, source TEXT NOT NULL, project TEXT, job TEXT, phase TEXT, agent TEXT, model TEXT, node TEXT,
      commit_sha TEXT, parent_id TEXT, config_hash TEXT, started INTEGER NOT NULL, ended INTEGER, outcome TEXT, mode TEXT, cost REAL,
      prompt_tokens INTEGER, cached_tokens INTEGER, output_tokens INTEGER)`);
    old.exec(`CREATE TABLE events (id TEXT PRIMARY KEY, source TEXT NOT NULL, run_id TEXT, project TEXT, job TEXT, phase TEXT, kind TEXT NOT NULL,
      name TEXT, started INTEGER NOT NULL, ended INTEGER NOT NULL, status TEXT, data TEXT, input TEXT, output TEXT)`);
    old.exec(`INSERT INTO runs (id, source, project, job, started) VALUES ('d1', 'dev-squad', 'p', '1', ${T0}), ('o1', 'sys-a', 'p', '1', ${T0})`);
    old.exec(`INSERT INTO events (id, source, project, job, kind, started, ended) VALUES ('de1', 'dev-squad', 'p', '1', 'call', ${T0}, ${T0}), ('oe1', 'sys-a', 'p', '1', 'call', ${T0}, ${T0})`);
    old.exec('PRAGMA user_version = 1');
    old.close();

    const moved = await openStore(path, T0);
    expect(moved.run('d1')).toMatchObject({ id: 'd1', tower: 'Dev Squad' });
    expect(moved.run('o1')).toMatchObject({ id: 'o1', tower: null });
    expect(moved.events({ source: 'dev-squad', project: 'p', job: 1 })).toMatchObject([{ id: 'de1', tower: 'Dev Squad' }]);
    expect(moved.events({ source: 'sys-a', project: 'p', job: 1 })).toMatchObject([{ id: 'oe1', tower: null }]);
    moved.close();

    const again = await openStore(path, T0);
    expect(again.run('d1')).toMatchObject({ tower: 'Dev Squad' });
    expect(again.runs({ source: 'dev-squad', project: 'p', job: 1 })).toHaveLength(1);
    again.close();
    const check = new DatabaseSync(path);
    expect(check.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
    check.close();
  });

  it('stores the tower of a run and of its events, and reads it back', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'rt', source: 'sys-a', tower: 'Sales Tower', project: 'p', job: 3, started: T0 });
    store.addEvent({ id: 'et', source: 'sys-a', tower: 'Sales Tower', project: 'p', job: 3, kind: 'call', started: T0, ended: T0 });
    expect(store.run('rt')).toMatchObject({ tower: 'Sales Tower' });
    expect(store.events({ source: 'sys-a', project: 'p', job: 3 })).toMatchObject([{ id: 'et', tower: 'Sales Tower' }]);
    store.close();
  });

  it('keeps the latest time a text was seen, whatever order it is stored in', async () => {
    const path = tempPath();
    const first = await openStore(path, T0);
    first.addEvent({ source: 'squad', project: 'p', job: 10, kind: 'a', started: T0, ended: T0 + 200, input: 'shared text' });
    first.addEvent({ source: 'squad', project: 'p', job: 10, kind: 'b', started: T0, ended: T0 + 100, input: 'shared text' });
    first.close();
    expect(seenOf(path, 'shared text')).toBe(T0 + 200);

    const second = await openStore(path, T0);
    second.addEvent({ source: 'squad', project: 'p', job: 10, kind: 'c', started: T0, ended: T0 + 300, input: 'shared text' });
    second.close();
    expect(seenOf(path, 'shared text')).toBe(T0 + 300);
  });
});

describe('replaceJobs (#588)', () => {
  const job = (id: string, events: object[], runs: object[] = []) => ({ source: 'sys-r', project: 'p', tower: 'T', job: 1, runs, events: events.map((e) => ({ id, kind: 'call', started: T0, ended: T0, ...e })) });
  const run = { id: 'rr', agent: 'coder', started: T0, ended: T0 + 5, outcome: 'pass' };

  it('stores a job with its run start and end fields, and its event texts', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ input: 'in-1', output: 'out-1' }, { id: 'e2', input: 'in-2' }], [run])]);
    expect(store.run('rr')).toMatchObject({ id: 'rr', source: 'sys-r', tower: 'T', job: '1', agent: 'coder', ended: T0 + 5, outcome: 'pass' });
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 })).toMatchObject([
      { id: 'e1', input: 'in-1', output: 'out-1' },
      { id: 'e2', input: 'in-2', output: null },
    ]);
    store.close();
  });

  it('replaces the rows of a job with the same ids, none stored twice', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ id: 'a' }], [run])]);
    store.replaceJobs([job('e1', [{ id: 'a' }, { id: 'b' }], [run])]);
    expect(store.runs({ source: 'sys-r', project: 'p', job: 1 })).toHaveLength(1);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['a', 'b']);
    store.close();
  });

  it('keeps the rows of another job, another project and another source', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'other-job', source: 'sys-r', project: 'p', job: 2, started: T0 });
    store.addEvent({ id: 'other-proj', source: 'sys-r', project: 'q', job: 1, kind: 'call', started: T0, ended: T0 });
    store.addEvent({ id: 'other-src', source: 'sys-s', project: 'p', job: 1, kind: 'call', started: T0, ended: T0 });
    store.replaceJobs([job('e1', [{ id: 'mine' }], [run])]);
    expect(store.run('other-job')).toBeDefined();
    expect(store.events({ source: 'sys-r', project: 'q', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['other-proj']);
    expect(store.events({ source: 'sys-s', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['other-src']);
    store.close();
  });

  it('replaces only the rows without a project when the project is null', async () => {
    const store = await openStore(tempPath(), T0);
    store.addEvent({ id: 'no-proj', source: 'sys-r', project: null, job: 1, kind: 'call', started: T0, ended: T0 });
    store.addEvent({ id: 'with-proj', source: 'sys-r', project: 'p', job: 1, kind: 'call', started: T0, ended: T0 });
    store.replaceJobs([{ source: 'sys-r', project: null, tower: null, job: 1, runs: [], events: [{ id: 'new', kind: 'call', started: T0, ended: T0 }] }]);
    expect(store.events({ source: 'sys-r', project: null, job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['new']);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['with-proj']);
    store.close();
  });

  it('keeps the earlier store when a later job in the list has a duplicate run id', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('before', [{ id: 'kept' }], [run])]);
    const second = { source: 'sys-r', project: 'q', tower: 'T', job: 2, runs: [run, run], events: [] };
    expect(() => store.replaceJobs([job('first', [{ id: 'gone' }]), second])).toThrow(/UNIQUE/);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['kept']);
    expect(store.runs({ source: 'sys-r', project: 'p', job: 1 })).toHaveLength(1);
    store.close();
  });

  it('stores an event text with SECRET without the key', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ id: 'k', input: `key ${SECRET}` }])]);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 })).toMatchObject([{ id: 'k', input: 'key [redacted]' }]);
    store.close();
  });

  it('replaces the rows of the same runs recorded under another project, leaving none of the old project', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ id: 'a' }, { id: 'b' }], [run])]);
    store.replaceJobs([{ ...job('e1', [{ id: 'a' }], [run]), project: 'q' }], { anyProject: true });
    expect(store.runs({ source: 'sys-r', project: 'p', job: 1 })).toHaveLength(0);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 })).toHaveLength(0);
    expect(store.runs({ source: 'sys-r', project: 'q', job: 1 }).map((r: { id: string }) => r.id)).toEqual(['rr']);
    expect(store.events({ source: 'sys-r', project: 'q', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['a']);
    store.close();
  });

  it('refuses the same job name and run id under another project, and leaves the first job as it was', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ id: 'kept' }], [run])]);
    expect(() => store.replaceJobs([{ ...job('e2', [{ id: 'new' }], [run]), project: 'q' }])).toThrow(/UNIQUE/);
    expect(store.run('rr')).toMatchObject({ id: 'rr', project: 'p', job: '1' });
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['kept']);
    expect(store.events({ source: 'sys-r', project: 'q', job: 1 })).toEqual([]);
    store.close();
  });

  it('refuses a run or an event id that another source holds, and changes nothing', async () => {
    const store = await openStore(tempPath(), T0);
    store.addEvent({ id: 'taken', source: 'sys-s', project: 'p', job: 1, kind: 'call', started: T0, ended: T0 });
    store.startRun({ id: 'taken-run', source: 'sys-s', project: 'p', job: 1, started: T0 });
    store.replaceJobs([job('mine', [{ id: 'kept' }], [run])]);
    expect(() => store.replaceJobs([job('e2', [{ id: 'taken' }])])).toThrow(/UNIQUE/);
    expect(() => store.replaceJobs([job('e3', [], [{ ...run, id: 'taken-run' }])])).toThrow(/UNIQUE/);
    expect(store.events({ source: 'sys-s', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['taken']);
    expect(store.runs({ source: 'sys-s', project: 'p', job: 1 }).map((r: { id: string }) => r.id)).toEqual(['taken-run']);
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['kept']);
    store.close();
  });

  it('finds a job, a run and an event named with a home folder, and ends its run once', async () => {
    const home = '/home/alex/shop';
    const store = await openStore(tempPath(), T0);
    const twice = { source: 'sys-r', project: 'p', tower: 'T', job: home, runs: [{ ...run, id: home }], events: [{ id: home, kind: 'call', started: T0, ended: T0 }] };
    store.replaceJobs([twice]);
    store.replaceJobs([twice]);
    expect(store.runs({ source: 'sys-r', project: 'p', job: '~/shop' })).toEqual([expect.objectContaining({ id: '~/shop', job: '~/shop', ended: T0 + 5, outcome: 'pass' })]);
    expect(store.events({ source: 'sys-r', project: 'p', job: '~/shop' }).map((e: StoredEvent) => e.id)).toEqual(['~/shop']);
    store.close();
  });

  it('stores a run with only its id, agent and start as a run with no end, outcome or phase', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [], [{ id: 'open', agent: 'coder', started: T0 }])]);
    expect(store.run('open')).toMatchObject({ id: 'open', agent: 'coder', ended: null, outcome: null, phase: null });
    store.close();
  });

  it('refuses a run id that another job of the same source holds, and leaves that job as it was', async () => {
    const store = await openStore(tempPath(), T0);
    store.replaceJobs([job('e1', [{ id: 'kept' }], [run])]);
    expect(() => store.replaceJobs([{ ...job('e2', [], [run]), job: 2 }])).toThrow(/UNIQUE/);
    expect(store.run('rr')).toMatchObject({ id: 'rr', job: '1' });
    expect(store.events({ source: 'sys-r', project: 'p', job: 1 }).map((e: StoredEvent) => e.id)).toEqual(['kept']);
    store.close();
  });
});
