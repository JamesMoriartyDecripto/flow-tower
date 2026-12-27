import './trace.css';
import { Lanes } from './Lanes';

/** The Trace workspace: drawn over the HUD while the tower scene is hidden. */
export default function TraceSpace() {
  return (
    <main className="trace" aria-label="Trace">
      <section className="trace-time" aria-label="Time bar">
        <Lanes />
      </section>
    </main>
  );
}
