import { describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { VoiceAction } from '../src/app/voice/commands';
import type { TraceOp } from '../src/app/voice/trace-commands';
import type { TourDeps } from '../src/app/voice/tour';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
const { parseCommand } = await import('../src/app/voice/commands');
const { parseTrace } = await import('../src/app/voice/trace-commands');
const { execute } = await import('../src/app/voice/actions');
const { useStore } = await import('../src/app/store');
const { useTrace } = await import('../src/app/trace/store');

const { workspace: ws } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
const squad = ws.towers['dev-squad/dev-squad.tower.yaml'];
const deps = { stop: () => undefined, tour: {} as TourDeps };

const inTrace = (text: string, space: 'trace' | 'analysis' = 'trace'): VoiceAction =>
  parseCommand(text, { ws, tower: squad, space, traces: true });

describe('voice trace commands (#529)', () => {
  it.each<[string, TraceOp]>([
    ['il prossimo', 'next'], ['prossimo', 'next'], ['avanti', 'next'], ['prossimo evento', 'next'], ['next', 'next'], ['next event', 'next'],
    ['il precedente', 'previous'], ['precedente', 'previous'], ['evento precedente', 'previous'], ['previous', 'previous'],
    ['prossima fase', 'next_phase'], ['fase successiva', 'next_phase'], ['next phase', 'next_phase'],
    ['fase precedente', 'previous_phase'], ['previous phase', 'previous_phase'],
    ['prossimo problema', 'next_problem'], ['prossimo errore', 'next_problem'], ['next problem', 'next_problem'], ['next error', 'next_problem'],
    ['riproduci', 'replay'], ['fai partire il replay', 'replay'], ['play', 'replay'], ['replay', 'replay'],
    ['pausa', 'pause'], ['ferma', 'pause'], ['stop', 'pause'], ['fermati', 'pause'], ['pause', 'pause'],
    ['tutto il lavoro', 'whole'], ['mostra tutto', 'whole'], ['whole job', 'whole'], ['show everything', 'whole'],
    ['indietro', 'back'], ['torna indietro', 'back'], ['back', 'back'], ['go back', 'back'],
    ['togli i filtri', 'search_off'], ['clear the filters', 'search_off'],
  ])('reads "%s" as %s in Trace', (text, op) => {
    expect(parseTrace(text, 'trace')).toEqual({ kind: 'trace', op });
    expect(inTrace(text)).toEqual({ kind: 'trace', op });
  });

  it('opens Trace and Analysis from the tower, in Italian and English', () => {
    expect(parseTrace('apri la timeline', 'tower')).toEqual({ kind: 'space', space: 'trace' });
    expect(parseTrace('vai alla traccia', 'tower')).toEqual({ kind: 'space', space: 'trace' });
    expect(parseTrace('show trace', 'tower')).toEqual({ kind: 'space', space: 'trace' });
    expect(parseTrace('go to the timeline', 'tower')).toEqual({ kind: 'space', space: 'trace' });
    expect(parseTrace('apri l analisi', 'tower')).toEqual({ kind: 'space', space: 'analysis' });
    expect(parseTrace('the analysis', 'tower')).toBeUndefined();
    expect(parseTrace('open the analysis', 'tower')).toEqual({ kind: 'space', space: 'analysis' });
  });

  it('goes back to the tower from Trace', () => {
    expect(inTrace('torna alla torre')).toEqual({ kind: 'space', space: 'tower' });
    expect(inTrace('back to the tower', 'analysis')).toEqual({ kind: 'space', space: 'tower' });
  });

  it('keeps "il prossimo" and "indietro" as the tower had them', () => {
    expect(parseCommand('il prossimo', { ws, tower: squad, space: 'tower', traces: true })).toEqual({ kind: 'step', dir: 1, what: 'auto' });
    expect(parseCommand('indietro', { ws, tower: squad, space: 'tower', traces: true })).toEqual({ kind: 'back' });
  });

  it('leaves "apri trace" to the tower when no job is recorded', () => {
    expect(parseCommand('apri trace', { ws, tower: squad, space: 'tower', traces: false })).toEqual(parseCommand('apri trace', { ws, tower: squad }));
  });

  it('does not read a node name as a command in Trace', () => {
    expect(inTrace('vai al nodo del triage')).toEqual({ kind: 'unknown' });
    expect(parseCommand('vai al nodo del triage', { ws, tower: squad, space: 'tower', traces: true })).toEqual({ kind: 'node', tower: squad.id, key: 'intake.triage' });
  });

  it('keeps library, hub and mic-off in Trace, and an explicit project', () => {
    expect(inTrace('torna alla libreria')).toEqual({ kind: 'library' });
    expect(inTrace('apri l hub')).toEqual({ kind: 'hub', tab: 'now' });
    expect(inTrace('spegni il microfono')).toEqual({ kind: 'mic-off' });
    expect(inTrace('apri il progetto della dev squad')).toEqual({ kind: 'tower', id: squad.id });
  });

  it('moves the trace store and leaves the selected node as it was', () => {
    useStore.setState({ workspace: ws });
    useStore.getState().select('intake.triage');
    useTrace.setState({ space: 'tower', phase: undefined, event: undefined, playing: false, hidden: new Set(), picked: new Set(), query: '' });
    expect(execute({ kind: 'trace', op: 'replay' }, deps)).toBe('Whole job');
    expect(useTrace.getState().playing).toBe(true);
    expect(execute({ kind: 'trace', op: 'pause' }, deps)).toBe('Whole job');
    expect(useTrace.getState().playing).toBe(false);
    expect(execute({ kind: 'trace', op: 'search_off' }, deps)).toBe('Whole job');
    expect(useStore.getState().selected).toBe('intake.triage');
  });
});
