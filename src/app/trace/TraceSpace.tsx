import './trace.css';
import { TimeBar } from './TimeBar';

/** The Trace workspace: drawn over the HUD while the tower scene is hidden. */
export default function TraceSpace() {
  return (
    <main className="trace" aria-label="Trace">
      <TimeBar />
    </main>
  );
}
