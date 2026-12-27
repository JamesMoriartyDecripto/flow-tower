import { FrameToggle } from './Details';
import { useFrames } from './frames';

/** The replay feed on the right of the trace space; shrinks to an icon in its corner like the other frames. */
export function ReplayFeed() {
  const shrunk = useFrames((s) => s.shrunk.feed);
  if (shrunk) return <FrameToggle frame="feed" corner />;
  return (
    <section className="panel trace-feed" aria-label="Replay feed">
      <FrameToggle frame="feed" />
      <h2>Replay</h2>
    </section>
  );
}
