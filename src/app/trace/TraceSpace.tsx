import './trace.css';
import { Analysis } from './Analysis';
import { Details } from './Details';
import { TimeBar } from './TimeBar';
import { TowerTip } from './TowerTip';
import { useFrames } from './frames';
import { useTrace } from './store';

/** The Trace workspace: drawn over the HUD while the tower scene is hidden. */
export default function TraceSpace() {
  const space = useTrace((s) => s.space);
  const timeShrunk = useFrames((s) => s.shrunk.time);
  return (
    <main className={timeShrunk ? 'trace time-shrunk' : 'trace'} aria-label="Trace">
      {space === 'analysis' ? <Analysis /> : <Details />}
      <TimeBar />
      <TowerTip />
    </main>
  );
}
