import type { TraceJobSummary } from '../../../server/trace-db';
import { Mark } from './Chart';
import type { Tile } from './tileModel';
import './board.css';

const BAR_H = 46;
const SHARE_H = 14;
const CUT_AT = 2.6;

function Drawing({ tile, onJob }: { tile: Tile; onJob: (job: TraceJobSummary) => void }) {
  if (tile.bars && tile.usual !== undefined) {
    const usual = tile.usual;
    const cutAt = usual * CUT_AT;
    const largest = Math.max(usual, ...tile.bars.map((b) => b.value));
    const top = usual > 0 ? Math.min(cutAt, largest) : largest;
    if (top === 0) return null;
    const h = (value: number) => (value / top) * BAR_H;
    const width = tile.bars.length * 8;
    return (
      <svg width={width} height={BAR_H} className="tile-drawing" role="img" aria-label={`${tile.name} against the usual`}>
        {tile.bars.map((b, i) => {
          const cut = usual > 0 && b.value > cutAt;
          const barH = cut ? h(cutAt) : h(b.value);
          return (
            <Mark key={i} tip={`${b.job.job}: ${b.text}`} onPick={() => onJob(b.job)}>
              <rect x={i * 8} y={BAR_H - barH} width={6} height={barH} fill={b.now ? 'var(--white)' : 'var(--dim)'} opacity={b.now ? 1 : 0.45} />
              {cut && <path d={`M${i * 8} ${BAR_H - barH + 3} l6 -3`} stroke="var(--warn)" />}
            </Mark>
          );
        })}
        <line x1={0} x2={width} y1={BAR_H - h(usual)} y2={BAR_H - h(usual)} stroke="var(--warn)" strokeDasharray="3 3" />
      </svg>
    );
  }
  if (tile.share !== undefined) {
    const color = tile.name === 'Spent on answers cut short' ? 'var(--error)' : 'var(--live-done)';
    return (
      <svg width={100} height={SHARE_H} className="tile-drawing" role="img" aria-label={`${tile.name} ${Math.round(tile.share * 100)}%`}>
        <rect x={0} y={0} width={100} height={SHARE_H} fill="var(--line-soft)" />
        <rect x={0} y={0} width={100 * tile.share} height={SHARE_H} fill={color} />
      </svg>
    );
  }
  return null;
}

/** A row of tiles, each a figure of the job with its line and drawing. */
export function Tiles({ tiles, onJob }: { tiles: Tile[]; onJob: (job: TraceJobSummary) => void }) {
  return (
    <div className="tiles">
      {tiles.map((t) => (
        <dl key={t.name} className="lib-stats tile">
          <div>
            <dt>{t.name}</dt>
            <dd>{t.value}</dd>
            <div className="tile-foot">
              <span className={t.tone ? `tile-line ${t.tone}` : 'tile-line'}>
                {t.direction === 'down' ? '▼ ' : t.direction === 'up' ? '▲ ' : ''}
                {t.line}
              </span>
              <Drawing tile={t} onJob={onJob} />
            </div>
          </div>
        </dl>
      ))}
    </div>
  );
}
