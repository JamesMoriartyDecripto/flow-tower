import type { Space } from '../trace/store';

/** A step, playback or filter action on the open job, spoken in the Trace and Analysis spaces. */
export type TraceOp = 'next' | 'previous' | 'next_phase' | 'previous_phase' | 'next_problem' | 'replay' | 'pause' | 'whole' | 'back' | 'search_off' | 'all_roles';

export type TraceVoice =
  | { kind: 'space'; space: Space }
  | { kind: 'trace'; op: TraceOp }
  | { kind: 'trace'; op: 'phase'; index: number }
  | { kind: 'trace'; op: 'only_role'; role: string };

const trace = (op: TraceOp): TraceVoice => ({ kind: 'trace', op });
const toSpace = (space: Space): TraceVoice => ({ kind: 'space', space });

/** Whole phrases heard inside Trace and Analysis, on norm()ed text. */
const IN_TRACE = new Map<string, TraceVoice>([
  ['torre', toSpace('tower')], ['torna alla torre', toSpace('tower')], ['vai alla torre', toSpace('tower')],
  ['tower', toSpace('tower')], ['back to the tower', toSpace('tower')], ['go to the tower', toSpace('tower')],
  ['trace', toSpace('trace')], ['analysis', toSpace('analysis')],
  ['il prossimo', trace('next')], ['prossimo', trace('next')], ['avanti', trace('next')],
  ['prossimo evento', trace('next')], ['next', trace('next')], ['next event', trace('next')],
  ['il precedente', trace('previous')], ['precedente', trace('previous')], ['evento precedente', trace('previous')], ['previous', trace('previous')],
  ['prossima fase', trace('next_phase')], ['fase successiva', trace('next_phase')], ['next phase', trace('next_phase')],
  ['fase precedente', trace('previous_phase')], ['previous phase', trace('previous_phase')],
  ['prossimo problema', trace('next_problem')], ['prossimo errore', trace('next_problem')],
  ['next problem', trace('next_problem')], ['next error', trace('next_problem')],
  ['riproduci', trace('replay')], ['fai partire il replay', trace('replay')], ['play', trace('replay')], ['replay', trace('replay')],
  ['pausa', trace('pause')], ['ferma', trace('pause')], ['stop', trace('pause')], ['fermati', trace('pause')], ['pause', trace('pause')],
  ['tutto il lavoro', trace('whole')], ['mostra tutto', trace('whole')], ['whole job', trace('whole')], ['show everything', trace('whole')],
  ['indietro', trace('back')], ['torna indietro', trace('back')], ['back', trace('back')], ['go back', trace('back')],
  ['togli i filtri', trace('search_off')], ['clear the filters', trace('search_off')],
]);

/** "apri la timeline", "vai alla traccia", "show trace": works from any workspace. */
const OPEN_TRACE = /^(apri|vai a|vai alla|mostra|open|go to|show) (la |il |the )?(trace|timeline|traccia)$/;
/** "apri l analisi", "go to the analysis": works from any workspace. */
const OPEN_ANALYSIS = /^(apri|vai a|vai alla|mostra|open|go to|show) (l |la |il |the )?(analisi|analysis)$/;

/** The Trace or Analysis command for a norm()ed transcript; undefined when it is not one. In the tower only the open phrases count. */
export function parseTrace(text: string, space: Space): TraceVoice | undefined {
  const inTrace = space === 'tower' ? undefined : IN_TRACE.get(text);
  if (inTrace) return inTrace;
  if (OPEN_TRACE.test(text)) return toSpace('trace');
  if (OPEN_ANALYSIS.test(text)) return toSpace('analysis');
  return undefined;
}
