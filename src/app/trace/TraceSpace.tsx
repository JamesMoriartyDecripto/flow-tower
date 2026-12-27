import './trace.css';
import { Details } from './Details';
import { TimeBar } from './TimeBar';
import { TowerTip } from './TowerTip';

/** The Trace workspace: drawn over the HUD while the tower scene is hidden. */
export default function TraceSpace() {
  return (
    <main className="trace" aria-label="Trace">
      <Details />
      <TimeBar />
      <TowerTip />
    </main>
  );
}
