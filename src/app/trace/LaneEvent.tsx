import { memo, type MouseEvent } from 'react';
import type { TraceEvent } from '../../core/trace';
import { eventLabel } from './labels';
import { duration } from './time';
import { TONE } from './tones';
import { toneOf, toolsOf, type Mark } from './view';

const STRIP_MIN_PX = 46;
const TITLE_MIN_PX = 90;

export const pct = (share: number) => `${share * 100}%`;

function tonesOf(event: TraceEvent): Mark[] {
  if (!event.run) return [];
  return event.run.verdict ? event.run.findings.map((f) => f.severity) : toolsOf(event).map(toneOf);
}

interface LaneEventProps {
  event: TraceEvent;
  left: number;
  width: number;
  top: number;
  px: number;
  lead: number;
  on: boolean;
  picked: boolean;
  phase?: string;
  onOpen: (event: TraceEvent, e: MouseEvent<HTMLButtonElement>) => void;
}

/** One event as a button on its lane; `px` is its width in pixels, and `lead` of it lies left of the view. */
export const LaneEvent = memo(function LaneEvent({ event: e, left, width, top, px, lead, on, picked, phase, onOpen }: LaneEventProps) {
  const shown = px - lead;
  const tones = shown > STRIP_MIN_PX ? tonesOf(e) : [];
  const classes = ['ev', e.failed ? 'bad' : '', on ? 'on' : '', picked ? 'picked' : ''].filter(Boolean).join(' ');
  return (
    <button
      className={classes}
      data-id={e.id}
      style={{ left: pct(left), width: pct(width), top, paddingLeft: lead > 0 ? lead + 4 : undefined }}
      title={eventLabel(e, phase).join('\n')}
      aria-label={`${e.title}, ${e.run?.agent ?? e.who}, ${duration(e.end - e.start)}`}
      onClick={(m) => onOpen(e, m)}
    >
      {tones.length > 0 && (
        <span className="strip">
          {tones.map((mark, i) => (
            <i key={i} style={{ background: TONE[mark] }} />
          ))}
        </span>
      )}
      {shown > TITLE_MIN_PX && <span className="ev-title">{e.title}</span>}
    </button>
  );
});
