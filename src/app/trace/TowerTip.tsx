import type { CSSProperties } from 'react';
import { uiScale } from '../hud/Tooltip';
import { useHover } from './hover';
import { eventLabel } from './labels';
import { useTrace } from './store';
import { eventsOf } from './view';

const OFFSET = 14;

/** A label beside the pointer for the tower mark under it; it flips to the other side near the window's edge. */
export function TowerTip() {
  const { id, x, y } = useHover();
  const job = useTrace((s) => s.job);
  const event = id === undefined || !job ? undefined : eventsOf(job).find((e) => e.id === id);
  if (!event || !job) return null;
  const phaseName = job.phases.find((p) => p.events.some((e) => e.id === event.id))?.name;
  const flipX = x > window.innerWidth / 2;
  const flipY = y > window.innerHeight / 2;
  const k = uiScale();
  const style: CSSProperties = {
    left: (x + (flipX ? -OFFSET : OFFSET)) / k,
    top: (y + (flipY ? -OFFSET : OFFSET)) / k,
    transform: `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})`,
  };
  return (
    <div className="tower-tip" style={style}>
      {eventLabel(event, phaseName).map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  );
}
