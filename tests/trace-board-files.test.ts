import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TracePhase, TraceRun } from '../src/core/trace';
import { fileTable } from '../src/app/trace/workRows';
import { FilesChart, hiddenNote, phasesThatFit } from '../src/app/trace/board/FilesChart';

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function runEvent(id: string, r: Partial<TraceRun> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start: 0, end: 1, failed: false, run: run(r) };
}

function phase(name: string, events: TraceEvent[]): TracePhase {
  return { name, kind: 'work', events };
}

function markup(phases: TracePhase[]): string {
  const noop = () => {};
  return renderToStaticMarkup(createElement(FilesChart, { table: fileTable(phases), onPick: noop, onFile: noop }));
}

describe('FilesChart', () => {
  it('draws no card when no file was edited or objected to', () => {
    expect(markup([phase('Plan', [runEvent('p')])])).toBe('');
  });

  it('names each file by its last two path parts and each phase in its column', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/app/trace/workRows.ts'] })]),
      phase('Fix 1', [runEvent('b', { files: ['src/app/trace/workRows.ts'] })]),
    ]);
    expect(html).toContain('Which files kept coming back?');
    expect(html).toContain('trace/workRows.ts');
    expect(html).toContain('Work');
    expect(html).toContain('Fix 1');
  });

  it('writes the edit count and a tip naming the file, the phase and the runs in a touched cell', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/a.ts'] })]),
      phase('Review 1', [
        runEvent('b', { files: ['src/a.ts'], findings: [{ id: 'f1', severity: 'high', file: 'src/a.ts', what: 'x' }] }),
        runEvent('c', { files: ['src/a.ts'] }),
      ]),
    ]);
    expect(html).toContain('2 edits');
    expect(html).toContain('src/a.ts, Review 1: edited by 2 runs, 1 objection');
  });

  it('writes "1 edit" for a single edit', () => {
    const html = markup([phase('Work', [runEvent('a', { files: ['src/a.ts'] })])]);
    expect(html).toContain('>1 edit<');
    expect(html).toContain('src/a.ts, Work: edited by 1 run"');
  });

  it('writes no edit text in a cell that only has an objection, and leaves it out of the tip', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/a.ts'] })]),
      phase('Review 1', [runEvent('b', { findings: [{ id: 'f1', severity: 'high', file: 'src/a.ts', what: 'x' }] })]),
    ]);
    expect(html).not.toContain('0 edits');
    expect(html).not.toContain('0 edit');
    expect(html).toContain('src/a.ts, Review 1: 1 objection"');
  });

  it('draws an empty cell in the line colour, with no tip', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/a.ts'] })]),
      phase('Review 1', []),
      phase('Fix 1', [runEvent('b', { files: ['src/a.ts'] })]),
    ]);
    expect(html).toContain('var(--line-soft)');
    expect(html).not.toContain('src/a.ts, Review 1');
  });

  it('shades a cell by its edits, not by the runs that only objected to the file', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/a.ts'] }), runEvent('b', { findings: [{ id: 'f1', severity: 'high', file: 'src/a.ts', what: 'x' }] })]),
    ]);
    expect(html).toContain('fill:color-mix(in srgb, #78a5e1 20%, transparent)');
  });

  it('draws a cell with only objections in the empty-cell fill, keeping its objection marks', () => {
    const html = markup([
      phase('Work', [runEvent('a', { files: ['src/a.ts'] })]),
      phase('Review 1', [runEvent('b', { findings: [{ id: 'f1', severity: 'high', file: 'src/a.ts', what: 'x' }] })]),
    ]);
    expect(html).toContain('fill:var(--line-soft)');
    expect(html).toContain('<circle');
  });

  it('adds the legend keys', () => {
    const html = markup([phase('Work', [runEvent('a', { files: ['src/a.ts'] })])]);
    expect(html).toContain('runs that edited it');
    expect(html).toContain('one objection');
  });

  it('fits all 8 phases in a 720px chart', () => {
    const phases = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
    expect(phasesThatFit(720, phases)).toBe(8);
  });

  it('fits fewer than 8 phases in a 250px chart', () => {
    const phases = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
    expect(phasesThatFit(250, phases)).toBeLessThan(8);
  });

  it('says nothing about hidden phases when none are hidden', () => {
    expect(hiddenNote(0)).toBe('');
  });

  it('says 1 earlier phase needs a wider window', () => {
    expect(hiddenNote(1)).toBe('1 earlier phase needs a wider window.');
  });

  it('says 2 earlier phases need a wider window', () => {
    expect(hiddenNote(2)).toBe('2 earlier phases need a wider window.');
  });
});
