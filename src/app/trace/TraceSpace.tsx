import { useEffect, useState } from 'react';
import './trace.css';
import { Analysis } from './Analysis';
import { Details } from './Details';
import { FrameEdge } from './FrameEdge';
import { ReplayFeed } from './ReplayFeed';
import { TimeBar } from './TimeBar';
import { TowerTip } from './TowerTip';
import { compact, DEFAULT_SHARES, type Frame, frameBounds, frameVars, framesOf, useFrames, type Viewport, within } from './frames';
import { useReplay } from './useReplay';
import { useTrace } from './store';
import { EmptyTrace } from './EmptyTrace';
import { NO_SCOPE, jobsFor } from './scope';

const windowSize = (): Viewport => ({ w: window.innerWidth, h: window.innerHeight });

/** The Trace workspace: drawn over the HUD while the tower scene is hidden. */
export default function TraceSpace() {
  const space = useTrace((s) => s.space);
  const playing = useTrace((s) => s.playing);
  const speed = useTrace((s) => s.speed);
  const scope = useTrace((s) => s.scope ?? NO_SCOPE);
  const jobs = useTrace((s) => s.jobs);
  const job = useTrace((s) => s.job);
  const status = useTrace((s) => s.status);
  const open = useTrace((s) => s.open);
  useReplay(playing, speed);
  const shrunk = useFrames((s) => s.shrunk);
  const shares = useFrames((s) => s.shares);
  const setShare = useFrames((s) => s.setShare);
  const setCompact = useFrames((s) => s.setCompact);
  const [view, setView] = useState(windowSize);
  const isCompact = compact(view);
  useEffect(() => {
    const onResize = () => setView(windowSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => setCompact(isCompact), [isCompact, setCompact]);
  const inTrace = space !== 'analysis';
  const sized = framesOf(view, shares, shrunk, !inTrace);
  const bounds = frameBounds(view, sized, shrunk, !inTrace);
  const extent: Record<Frame, number> = { details: view.w, time: view.h, feed: view.w };
  const resize = (frame: Frame, px: number) => {
    const [lo, hi] = bounds[frame];
    setShare(frame, within(px, lo, hi) / extent[frame]);
  };
  if (space !== 'tower' && !job && status !== 'loading') {
    const { own, others, unnamed } = jobsFor(jobs, scope);
    return (
      <main className="trace" aria-label="Trace">
        <EmptyTrace tower={scope.names[scope.names.length - 1] ?? ''} unnamed={unnamed} own={own} others={others} open={open} />
      </main>
    );
  }
  return (
    <main
      className={['trace', shrunk.time && 'time-shrunk', isCompact && 'compact'].filter(Boolean).join(' ')}
      style={frameVars(sized)}
      aria-label="Trace"
    >
      {inTrace ? <Details /> : <Analysis />}
      {inTrace && !isCompact && !shrunk.details && (
        <FrameEdge
          axis="x"
          label="Width of the details"
          className="details-edge"
          size={sized.details * view.w}
          bounds={bounds.details}
          grow={1}
          onSize={(px) => resize('details', px)}
          onReset={() => setShare('details', DEFAULT_SHARES.details)}
        />
      )}
      {inTrace && <ReplayFeed />}
      {inTrace && !isCompact && !shrunk.feed && (
        <FrameEdge
          axis="x"
          label="Width of the feed"
          className="feed-edge"
          size={sized.feed * view.w}
          bounds={bounds.feed}
          grow={-1}
          onSize={(px) => resize('feed', px)}
          onReset={() => setShare('feed', DEFAULT_SHARES.feed)}
        />
      )}
      {!isCompact && !shrunk.time && (
        <FrameEdge
          axis="y"
          label="Height of the time bar"
          className="time-edge"
          size={sized.time * view.h}
          bounds={bounds.time}
          grow={-1}
          onSize={(px) => resize('time', px)}
          onReset={() => setShare('time', DEFAULT_SHARES.time)}
        />
      )}
      <TimeBar />
      <TowerTip />
    </main>
  );
}
