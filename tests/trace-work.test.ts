import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TracePhase, TraceRun, TraceStep } from '../src/core/trace';
import { checkCounts, failedTargets, fileTable, hasWork, topTools, workers } from '../src/app/trace/workRows';

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone: 'read', cut: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: 0, end: 1, failed: false, ...over };
}

function runEvent(id: string, r: Partial<TraceRun> = {}): TraceEvent {
  return event(id, { run: run(r) });
}

function finding(file: string): TraceFinding {
  return { id: `f-${file}`, severity: 'high', file, what: 'x' };
}

function phase(name: string, events: TraceEvent[], kind: TracePhase['kind'] = 'work'): TracePhase {
  return { name, kind, events };
}

describe('fileTable', () => {
  it('counts, per phase, the runs that edited a file and the objections that name it', () => {
    const build = runEvent('b', { files: ['src/a.ts'], findings: [finding('src/a.ts')] });
    const phases = [
      phase('Work', [runEvent('a', { files: ['src/a.ts', 'src/b.ts'] })]),
      phase('Review 1', [build], 'review'),
    ];
    const table = fileTable(phases);
    expect(table.phases).toEqual(['Work', 'Review 1']);
    expect(table.files).toBe(2);
    expect(table.rows.find((r) => r.file === 'src/a.ts')?.cells).toMatchObject([
      { edits: 1, objections: 0 },
      { edits: 1, objections: 1 },
    ]);
  });

  it('counts an objection that names a line of a file as that file', () => {
    const build = runEvent('b', { findings: [finding('src/a.ts:321'), finding('src/a.ts:12-30')] });
    const table = fileTable([phase('Review 1', [build], 'review')]);
    expect(table.files).toBe(1);
    expect(table.rows[0]).toMatchObject({ file: 'src/a.ts', cells: [{ edits: 0, objections: 2 }] });
  });

  it('lists a file edited in four phases before one edited nineteen times in a single phase', () => {
    const once = phase('Work', Array.from({ length: 19 }, (_, i) => runEvent(`w${i}`, { files: ['src/big.ts'] })));
    const spread = [4, 3, 3, 3].map((n, i) => phase(`Fix ${i + 1}`, Array.from({ length: n }, (_, k) => runEvent(`f${i}${k}`, { files: ['src/spread.ts'] }))));
    const table = fileTable([once, ...spread]);
    expect(table.rows.slice(0, 2).map((r) => r.file)).toEqual(['src/spread.ts', 'src/big.ts']);
  });

  it('lists the files edited again in later phases first, then by objections, and at most twelve', () => {
    const files = Array.from({ length: 20 }, (_, i) => `src/f${i}.ts`);
    const work = phase('Work', [runEvent('a', { files })]);
    const again = phase('Fix 1', [runEvent('b', { files: ['src/f7.ts'] }), runEvent('c', { findings: [finding('src/f9.ts')] })]);
    const table = fileTable([work, again]);
    expect(table.rows).toHaveLength(12);
    expect(table.rows[0].file).toBe('src/f7.ts');
    expect(table.rows[1].file).toBe('src/f9.ts');
  });

  it('breaks a tie in objections by the edits of a file, not by the runs that objected to it', () => {
    const events = [
      runEvent('r1', { files: ['src/r.ts'] }),
      runEvent('r2', { findings: [finding('src/r.ts')] }),
      runEvent('r3', { findings: [finding('src/r.ts')] }),
      runEvent('s1', { files: ['src/s.ts'] }),
      runEvent('s2', { files: ['src/s.ts'] }),
      runEvent('s3', { findings: [finding('src/s.ts'), finding('src/s.ts')] }),
    ];
    const table = fileTable([phase('Work', events)]);
    expect(table.rows.map((row) => row.file)).toEqual(['src/s.ts', 'src/r.ts']);
  });

  it('lists the runs that edited a file or objected to it in a phase, each run once', () => {
    const a = runEvent('a', { files: ['src/a.ts', 'src/a.ts'], findings: [finding('src/a.ts:3')] });
    const table = fileTable([phase('Work', [a])]);
    expect(table.rows[0].cells[0].runs.map((e) => e.id)).toEqual(['a']);
  });

  it('shows only the last eight phases where a listed file was touched, and counts the hidden ones', () => {
    const phases = Array.from({ length: 10 }, (_, i) => phase(`Fix ${i}`, i === 0 || i === 9 ? [runEvent(`r${i}`, { files: ['src/a.ts'] })] : []));
    const table = fileTable(phases);
    expect(table.phases).toEqual(['Fix 0', 'Fix 9']);
    expect(table.hiddenPhases).toBe(8);
  });

  it('leaves out a file edited only in phases that are not among the last eight shown', () => {
    const phases = Array.from({ length: 12 }, (_, i) =>
      phase(`Fix ${i}`, [runEvent(`e${i}`, { files: [i < 2 ? 'src/old.ts' : `src/n${i}.ts`] })]),
    );
    const table = fileTable(phases);
    expect(table.phases).toEqual(['Fix 4', 'Fix 5', 'Fix 6', 'Fix 7', 'Fix 8', 'Fix 9', 'Fix 10', 'Fix 11']);
    expect(table.rows.map((r) => r.file)).not.toContain('src/old.ts');
    expect(table.files).toBe(11);
  });

  it('keeps every phase when there are eight or fewer, touched or not', () => {
    const phases = [phase('Work', [runEvent('a', { files: ['src/a.ts'] })]), phase('Review', [])];
    const table = fileTable(phases);
    expect(table.phases).toEqual(['Work', 'Review']);
    expect(table.hiddenPhases).toBe(0);
  });
});

describe('workers', () => {
  it('counts calls and failed calls per agent and model, the busiest first', () => {
    const phases = [
      phase('Work', [
        runEvent('a', {
          agent: 'coder',
          model: 'opus',
          steps: [step(), step({ failed: true }), step({ kind: 'call' })],
        }),
        runEvent('b', { agent: 'reviewer', model: 'sonnet', steps: [step(), step(), step()] }),
      ]),
    ];
    expect(workers(phases.flatMap((p) => p.events)).map((r) => [r.who, r.calls, r.failed])).toEqual([
      ['reviewer · sonnet', 3, 0],
      ['coder · opus', 2, 1],
    ]);
  });
});

describe('topTools', () => {
  it('gives the ten most used tools by name, with calls and failed calls', () => {
    const names = Array.from({ length: 12 }, (_, i) => `tool${i}`);
    const steps = names.flatMap((name, i) => Array.from({ length: 12 - i }, (_, n) => step({ name, failed: n === 0 })));
    const rows = topTools([runEvent('a', { steps })]);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ name: 'tool0', calls: 12, failed: 1 });
    expect(rows[9]).toMatchObject({ name: 'tool9', calls: 3, failed: 1 });
  });

  it('lists the runs that used each tool, and the runs where it failed, each run once', () => {
    const a = runEvent('a', { steps: [step({ name: 'typecheck' }), step({ name: 'typecheck', failed: true })] });
    const b = runEvent('b', { steps: [step({ name: 'typecheck' })] });
    const row = topTools([a, b]).find((r) => r.name === 'typecheck');
    expect(row?.runs.map((e) => e.id)).toEqual(['a', 'b']);
    expect(row?.failedRuns.map((e) => e.id)).toEqual(['a']);
  });
});

describe('failedTargets', () => {
  it('counts the failed calls per target, the most failed first, and leaves out calls that did not fail', () => {
    const a = runEvent('a', {
      steps: [
        step({ target: 'tests/a.test.ts', failed: true }),
        step({ target: 'typecheck', failed: true }),
        step({ target: 'typecheck', failed: true }),
        step({ target: 'typecheck' }),
        step({ target: 'src/x.ts' }),
      ],
    });
    expect(failedTargets([a])).toEqual([
      { target: 'typecheck', times: 2 },
      { target: 'tests/a.test.ts', times: 1 },
    ]);
  });

  it('counts a failed call with no target under its tool name, with spaces for underscores', () => {
    const a = runEvent('a', {
      steps: [step({ name: 'write_file', failed: true }), step({ name: 'write_file', target: '', failed: true })],
    });
    expect(failedTargets([a])).toEqual([{ target: 'write file', times: 2 }]);
  });
});

describe('hasWork', () => {
  it('has nothing to draw for runs with no file, tool call or check', () => {
    expect(hasWork([phase('Plan', [event('p'), runEvent('a')])])).toBe(false);
  });

  it('has something to draw when a run edited a file, or made a tool call', () => {
    expect(hasWork([phase('Work', [runEvent('a', { files: ['src/a.ts'] })])])).toBe(true);
    expect(hasWork([phase('Work', [runEvent('a', { steps: [step()] })])])).toBe(true);
  });
});

describe('checkCounts', () => {
  it('sorts runs by whether their checks passed at once, after a fix, or still fail', () => {
    const passed = runEvent('a', { steps: [step({ tone: 'check' })] });
    const recovered = runEvent('b', { steps: [step({ tone: 'check', failed: true }), step({ tone: 'check' })] });
    const failing = runEvent('c', { steps: [step({ tone: 'check' }), step({ tone: 'check', failed: true })] });
    const none = runEvent('d', { steps: [step({ tone: 'edit' })] });
    expect(checkCounts([passed, recovered, failing, none])).toEqual({ first: 1, recovered: 1, failing: 1 });
  });
});
