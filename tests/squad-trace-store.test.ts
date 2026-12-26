import { mkdtempSync, readFileSync, rmSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
    store.startRun({ id: 'r1', project: 'p', issue: 7, step: 's1', role: 'coder', model: 'm', node: 'n', commit: 'abc', started: T0 });
    store.addEvent({ id: 'late', runId: 'r1', project: 'p', issue: 7, kind: 'tool', name: 'b', started: T0 + 20, ended: T0 + 21, input: 'in-b', output: 'out-b' });
    store.addEvent({ id: 'first', runId: 'r1', project: 'p', issue: 7, kind: 'tool', name: 'a', started: T0 + 10, ended: T0 + 11, data: { n: 1 }, input: 'in-a', output: null });
    store.endRun('r1', { ended: T0 + 30, outcome: 'pass', mode: 'loop', cost: null, promptTokens: 1, cachedTokens: 0, outputTokens: 2 });

    expect(store.run('r1')).toMatchObject({ id: 'r1', issue: '7', role: 'coder', commit_sha: 'abc', outcome: 'pass', cost: null, output_tokens: 2 });
    expect(store.run('missing')).toBeUndefined();
    expect(store.events({ project: 'p', issue: 7 }).map((e: StoredEvent) => [e.id, e.data, e.input, e.output])).toEqual([
      ['first', { n: 1 }, 'in-a', null],
      ['late', null, 'in-b', 'out-b'],
    ]);
    store.close();
  });

  it('stores the same input on two events as one text row', async () => {
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ project: 'p', issue: 1, kind: 'a', started: T0, ended: T0, input: 'same text' });
    store.addEvent({ project: 'p', issue: 1, kind: 'b', started: T0, ended: T0, input: 'same text' });
    store.close();
    expect(countTexts(path)).toBe(1);
  });

  it('writes a redacted key from input, name and data as [redacted] in the file bytes', async () => {
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ project: 'p', issue: 2, kind: 'tool', name: SECRET, started: T0, ended: T0, data: { note: SECRET }, input: `key ${SECRET}` });
    store.addEvent({ project: 'p', issue: 2, kind: 'tool', started: T0 + 1, ended: T0 + 1, output: 'second write' });
    store.close();
    const bytes = [path, `${path}-wal`].filter(existsSync).map((f) => readFileSync(f).toString('latin1')).join('\n');
    expect(bytes).not.toContain(K);
    expect(bytes).toContain('[redacted]');
  });

  it('creates the file with mode 0600, and its -wal and -shm files too', async () => {
    if (process.platform === 'win32') return;
    const path = tempPath();
    const store = await openStore(path, T0);
    store.addEvent({ project: 'p', issue: 3, kind: 'tool', started: T0, ended: T0, input: 'x' });
    for (const f of [path, `${path}-wal`, `${path}-shm`]) {
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).mode & 0o777, f).toBe(0o600);
    }
    store.close();
  });

  it('finds an event written with issue 7 when asked with issue "7"', async () => {
    const store = await openStore(tempPath(), T0);
    store.addEvent({ id: 'n7', project: 'p', issue: 7, kind: 'tool', started: T0, ended: T0 });
    expect(store.events({ project: 'p', issue: '7' }).map((e: StoredEvent) => e.id)).toEqual(['n7']);
    store.close();
  });

  it('reads a run step given as a key back as [redacted]', async () => {
    const store = await openStore(tempPath(), T0);
    store.startRun({ id: 'r2', project: 'p', issue: 8, step: SECRET, started: T0 });
    expect(store.run('r2')).toMatchObject({ step: '[redacted]' });
    store.close();
  });

  it('lets two processes create the same new file at once, and keeps all 100 events', async () => {
    const path = tempPath();
    const script = `
      const { openStore } = await import(process.env.STORE_URL);
      const store = await openStore(process.env.STORE_PATH, ${T0});
      for (let i = 0; i < 50; i++) {
        store.addEvent({ project: 'p', issue: 9, kind: process.env.STORE_TAG, started: ${T0} + i, ended: ${T0} + i });
      }
      store.close();
    `;
    const env = { ...process.env, STORE_URL: pathToFileURL(resolve('tools/squad/trace-store.mjs')).href, STORE_PATH: path };
    const runChild = (tag: string) => new Promise<number | null>((done) => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, STORE_TAG: tag }, stdio: 'ignore' });
      child.on('exit', (code) => done(code));
    });
    expect(await Promise.all([runChild('a'), runChild('b')])).toEqual([0, 0]);
    const store = await openStore(path, T0);
    expect(store.events({ project: 'p', issue: 9 })).toHaveLength(100);
    store.close();
  });

  it('keeps a text at 14 days and reads it null at 15 days, while the event stays', async () => {
    const path = tempPath();
    const first = await openStore(path, T0);
    first.addEvent({ id: 'e', project: 'p', issue: 4, kind: 'tool', started: T0, ended: T0, input: 'kept until day 14' });
    first.close();

    const at14 = await openStore(path, T0 + 14 * DAY);
    expect(at14.events({ project: 'p', issue: 4 })[0].input).toBe('kept until day 14');
    at14.close();

    const at15 = await openStore(path, T0 + 15 * DAY);
    expect(at15.events({ project: 'p', issue: 4 })).toMatchObject([{ id: 'e', input: null }]);
    at15.close();
  });

  it('deletes a run and its events at 396 days', async () => {
    const path = tempPath();
    const first = await openStore(path, T0);
    first.startRun({ id: 'old', project: 'p', issue: 5, started: T0 });
    first.addEvent({ project: 'p', issue: 5, kind: 'tool', started: T0, ended: T0 });
    first.close();

    const later = await openStore(path, T0 + 396 * DAY);
    expect(later.run('old')).toBeUndefined();
    expect(later.events({ project: 'p', issue: 5 })).toEqual([]);
    later.close();
  });

  it('lets two stores open on one file both write', async () => {
    const path = tempPath();
    const a = await openStore(path, T0);
    const b = await openStore(path, T0);
    a.addEvent({ project: 'p', issue: 6, kind: 'a', started: T0, ended: T0 });
    b.addEvent({ project: 'p', issue: 6, kind: 'b', started: T0 + 1, ended: T0 + 1 });
    expect(a.events({ project: 'p', issue: 6 }).map((e: StoredEvent) => e.kind)).toEqual(['a', 'b']);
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
});
