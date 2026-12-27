import { useTrace } from './store';

/** The playhead line over the lanes: drawn only while it sits inside the visible range. */
export function Playhead({ width, offset }: { width: number; offset: number }) {
  const head = useTrace((s) => s.head);
  const range = useTrace((s) => s.range);
  if (!(head < 1 && head >= range[0] && head <= range[1])) return null;
  return <div className="playhead" style={{ left: offset + ((head - range[0]) / (range[1] - range[0])) * width }} />;
}
