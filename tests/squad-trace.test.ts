import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { SOURCE, openTrace, tracePath, tracingOn } from '../tools/squad/trace.mjs';
import { openStore } from '../tools/squad/trace-store.mjs';

/** A user folder for the squad: FLOW_TOWER_HOME is a temp folder, so no test reads or writes the real one. */
function home(config?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tower-trace-'));
  if (config !== undefined) writeFileSync(join(dir, 'config.json'), config);
  return { dir, env: { FLOW_TOWER_HOME: dir } as NodeJS.ProcessEnv };
}

const base = { project: 'demo', job: '525', phase: 'coder' };
const now = Date.now();
const event = { kind: 'call', name: 'read', started: now, ended: now + 1, input: 'hello' };

describe('tracing switch', () => {
  it('is off unless config.json says "tracing": true, and then no runs.db is written', async () => {
    for (const config of [undefined, '{"tracing": false}', '{"tracing": "true"}', '{ nope']) {
      const { dir, env } = home(config);
      expect(tracingOn(env)).toBe(false);
      const trace = await openTrace(env, base, () => {});
      expect(trace.on).toBe(false);
      expect(trace.event(event)).toBeUndefined();
      expect(existsSync(join(dir, 'runs.db'))).toBe(false);
    }
  });

  it('is on for JSONC with comments and trailing commas, and keeps // inside a string', () => {
    const { env } = home('{ // note\n "url": "http://x//y", "tracing": true, }');
    expect(tracingOn(env)).toBe(true);
  });

  it('is on when a comment follows the trailing comma after "tracing": true', () => {
    const { env } = home('{\n  "tracing": true, // note\n}');
    expect(tracingOn(env)).toBe(true);
  });

  it('writes an event that reads back with the base project, job and phase, and the squad source', async () => {
    const { env } = home('{ "tracing": true }');
    const trace = await openTrace(env, base, () => {});
    expect(trace.on).toBe(true);
    const id = trace.event(event);
    expect(typeof id).toBe('string');
    trace.close();

    const store = await openStore(tracePath(env));
    const [row] = store.events({ source: SOURCE, project: 'demo', job: '525' });
    store.close();
    expect(row).toMatchObject({ id, source: 'dev-squad', project: 'demo', job: '525', phase: 'coder', kind: 'call', name: 'read', input: 'hello' });
  });

  it('warns once and records nothing when runs.db is a folder', async () => {
    const { dir, env } = home('{ "tracing": true }');
    mkdirSync(join(dir, 'runs.db'));
    const warnings: string[] = [];
    const trace = await openTrace(env, base, (m: string) => warnings.push(m));
    expect(trace.on).toBe(false);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^tracing off/);
  });

  it('warns once when a call fails after close, and then does nothing without throwing', async () => {
    const { env } = home('{ "tracing": true }');
    const warnings: string[] = [];
    const trace = await openTrace(env, base, (m: string) => warnings.push(m));
    trace.close();
    expect(() => trace.event(event)).not.toThrow();
    expect(() => trace.event(event)).not.toThrow();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^tracing incomplete/);
  });

  it('keeps recording after one failed call, and warns only for the first', async () => {
    const { env } = home('{ "tracing": true }');
    const warnings: string[] = [];
    const trace = await openTrace(env, base, (m: string) => warnings.push(m));
    const blocker = new DatabaseSync(tracePath(env));
    blocker.exec('BEGIN IMMEDIATE');
    expect(trace.event(event)).toBeUndefined();
    blocker.exec('ROLLBACK');
    blocker.close();
    const id = trace.event({ ...event, input: 'after' });
    trace.close();

    expect(typeof id).toBe('string');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^tracing incomplete/);
    const store = await openStore(tracePath(env));
    const rows = store.events({ source: SOURCE, project: 'demo', job: '525' });
    store.close();
    expect(rows.map((r: { input: string }) => r.input)).toEqual(['after']);
  });
});
