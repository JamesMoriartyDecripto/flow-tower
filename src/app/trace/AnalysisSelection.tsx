import type { TraceEvent } from '../../core/trace';
import { clock } from './time';

const LISTED = 5;

interface Props {
  events: TraceEvent[];
  onOpen: (event: TraceEvent) => void;
  onTrace: () => void;
  onClear: () => void;
}

/** The picked events in one line that never wraps: their first titles open them, and the rest can be seen in Trace. */
export function Selection({ events, onOpen, onTrace, onClear }: Props) {
  const count = events.length;
  return (
    <div className="selection">
      <p>
        <span role="status">{`${count} ${count === 1 ? 'event' : 'events'} selected`}</span>
        {events.slice(0, LISTED).map((event) => (
          <button key={event.id} onClick={() => onOpen(event)}>
            {`${clock(event.start, event.start)} ${event.title}`}
          </button>
        ))}
        {count > LISTED && <span className="dim">{`and ${count - LISTED} more`}</span>}
      </p>
      <button onClick={onTrace}>See in Trace</button>
      <button onClick={onClear}>Clear</button>
    </div>
  );
}
